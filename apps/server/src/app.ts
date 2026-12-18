import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { Hono, type Context } from 'hono';
import { cors } from 'hono/cors';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import {
  EngineError,
  IQaptchaEngine,
  type AnswerRequest,
  type SiteConfig,
  type TelemetryInput,
} from '@iqaptcha/core';

export const SERVICE_NAME = 'iqaptcha';
export const SERVICE_VERSION = '0.1.0';
export const DEFAULT_WIDGET_PATH = fileURLToPath(new URL('../../../packages/widget/dist/iqaptcha.js', import.meta.url));

export interface AppConfig {
  /** Pre-built engine (tests / custom wiring). When provided, secret/sites are ignored. */
  engine?: IQaptchaEngine;
  secret?: string;
  sites?: readonly SiteConfig[];
  /** Path to the built widget bundle served at GET /widget.js. */
  widgetPath?: string;
  /** CORS origin(s) for /api/*. Defaults to "*". */
  allowedOrigins?: string | string[];
  now?: () => number;
  randomSeed?: () => number;
  randomId?: (bytes?: number) => string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

async function readJsonObject(c: Context): Promise<Record<string, unknown> | null> {
  try {
    const parsed: unknown = await c.req.json();
    return isRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** Accepts JSON or application/x-www-form-urlencoded (reCAPTCHA-compatible secret/response fields). */
async function readVerifyFields(c: Context): Promise<{ secret: string; response: string }> {
  const contentType = (c.req.header('content-type') ?? '').toLowerCase();
  let secret = '';
  let response = '';
  if (contentType.includes('application/json')) {
    const body = await readJsonObject(c);
    if (body) {
      if (typeof body.secret === 'string') secret = body.secret;
      if (typeof body.response === 'string') response = body.response;
    }
  } else {
    try {
      const form = await c.req.parseBody();
      if (typeof form.secret === 'string') secret = form.secret;
      if (typeof form.response === 'string') response = form.response;
    } catch {
      // Unparseable bodies are treated as empty fields; siteverify answers 200 with error_codes.
    }
  }
  return { secret, response };
}

function createWidgetHandler(widgetPath: string) {
  let cache: { mtimeMs: number; body: string } | null = null;
  return async (c: Context) => {
    try {
      const info = await stat(widgetPath);
      if (!cache || cache.mtimeMs !== info.mtimeMs) {
        cache = { mtimeMs: info.mtimeMs, body: await readFile(widgetPath, 'utf8') };
      }
    } catch {
      return c.json(
        { error: 'widget-not-built', message: 'Widget bundle not found. Run `bun run build:widget` first.' },
        503,
      );
    }
    c.header('Content-Type', 'text/javascript; charset=utf-8');
    c.header('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
    c.header('Access-Control-Allow-Origin', '*');
    c.header('X-Content-Type-Options', 'nosniff');
    return c.body(cache.body, 200);
  };
}

/**
 * Build the Hono application. All business logic lives in @iqaptcha/core; this layer only
 * validates transport shapes, maps EngineErrors to HTTP responses and serves the widget bundle.
 */
export function createApp(config: AppConfig): Hono {
  let engine: IQaptchaEngine;
  if (config.engine) {
    engine = config.engine;
  } else {
    if (!config.secret) throw new Error('createApp: secret or engine is required');
    if (!config.sites || config.sites.length === 0) throw new Error('createApp: sites or engine is required');
    engine = new IQaptchaEngine({
      secret: config.secret,
      sites: config.sites,
      now: config.now,
      randomSeed: config.randomSeed,
      randomId: config.randomId,
    });
  }

  const app = new Hono();
  const allowedOrigins = config.allowedOrigins ?? '*';
  const widgetHandler = createWidgetHandler(config.widgetPath ?? DEFAULT_WIDGET_PATH);

  // --- cross-cutting middleware -------------------------------------------
  app.use(
    '/api/*',
    cors({
      origin: allowedOrigins,
      allowMethods: ['POST', 'GET', 'OPTIONS'],
      allowHeaders: ['Content-Type'],
      maxAge: 86400,
    }),
  );
  app.use('/api/*', async (c, next) => {
    const length = Number(c.req.header('content-length') ?? '0');
    if (Number.isFinite(length) && length > 64 * 1024) {
      return c.json({ error: 'payload-too-large', message: 'Request body exceeds 64 KB.' }, 413);
    }
    await next();
  });

  app.onError((err, c) => {
    if (err instanceof EngineError) {
      return c.json({ error: err.code, message: err.message }, err.status as ContentfulStatusCode);
    }
    console.error('[iqaptcha] unhandled error:', err);
    return c.json({ error: 'internal-error', message: 'Unexpected server error.' }, 500);
  });

  app.notFound((c) => c.json({ error: 'not-found', message: `No route for ${c.req.method} ${c.req.path}` }, 404));

  // --- meta ----------------------------------------------------------------
  app.get('/', (c) =>
    c.json({
      name: SERVICE_NAME,
      version: SERVICE_VERSION,
      endpoints: {
        start: 'POST /api/v1/session/start',
        next: 'POST /api/v1/session/next',
        siteverify: 'POST /api/v1/siteverify',
        widget: 'GET /widget.js',
        health: 'GET /health',
      },
      docs: 'See README.md and PSYCHOMETRICS.md in the repository.',
    }),
  );

  app.get('/health', (c) => c.json({ ok: true, service: SERVICE_NAME, version: SERVICE_VERSION }));

  // --- API v1 --------------------------------------------------------------
  app.post('/api/v1/session/start', async (c) => {
    const body = await readJsonObject(c);
    if (!body) {
      return c.json({ error: 'invalid-body', message: 'Expected a JSON object body with a site_key field.' }, 400);
    }
    const siteKey = body.site_key;
    if (typeof siteKey !== 'string' || siteKey.trim().length === 0) {
      return c.json({ error: 'missing-site-key', message: 'site_key is required.' }, 400);
    }
    const result = await engine.startSession(siteKey.trim());
    return c.json(result, 200);
  });

  app.post('/api/v1/session/next', async (c) => {
    const body = await readJsonObject(c);
    if (!body) {
      return c.json({ error: 'invalid-body', message: 'Expected a JSON object body.' }, 400);
    }
    if (typeof body.session_token !== 'string') {
      return c.json({ error: 'invalid-session', message: 'session_token is required.' }, 400);
    }
    const request: AnswerRequest = {
      session_token: body.session_token,
      item_id: body.item_id as string,
      answer_index: body.answer_index as number | null,
    };
    if (typeof body.response_time_ms === 'number' && Number.isFinite(body.response_time_ms)) {
      request.response_time_ms = body.response_time_ms;
    }
    if (isRecord(body.telemetry)) request.telemetry = body.telemetry as TelemetryInput;
    const result = await engine.submitAnswer(request);
    return c.json(result, 200);
  });

  app.post('/api/v1/siteverify', async (c) => {
    const fields = await readVerifyFields(c);
    const result = await engine.siteverify(fields);
    return c.json(result, 200);
  });

  // --- widget bundle -------------------------------------------------------
  app.get('/widget.js', widgetHandler);

  return app;
}
