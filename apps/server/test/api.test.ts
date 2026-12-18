import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Hono } from 'hono';
import {
  createApp,
  DEFAULT_WIDGET_PATH,
  SERVICE_VERSION,
  type AppConfig,
} from '../src/app';
import { loadSiteConfigs, resolveMasterSecret, DEMO_SITES, DEV_SECRET } from '../src/sites';

const SECRET = 'api-server-master-secret-0123456789';
const SITES = [
  { siteKey: 'api_test_100', secretKey: 'api_test_secret_100_abcdefgh', name: 'API Open', minIq: 100 },
  { siteKey: 'api_test_110', secretKey: 'api_test_secret_110_abcdefgh', name: 'API Club', minIq: 110 },
  { siteKey: 'api_test_170', secretKey: 'api_test_secret_170_abcdefgh', name: 'API Titan', minIq: 170 },
] as const;
const FIXTURE_PATH = fileURLToPath(new URL('./fixtures/widget-fixture.js', import.meta.url));
const FIXTURE_CODE = readFileSync(FIXTURE_PATH, 'utf8');

// Import from the workspace package the same way server/src does.
import { generatePuzzle, type ClientItem } from '@iqaptcha/core';

interface TestApp {
  app: Hono;
  advance: (ms: number) => void;
  now: () => number;
  seedLog: number[];
}

function makeTestApp(override: Partial<AppConfig> = {}, startSeed = 4242): TestApp {
  let now = 1_800_000_000_000;
  let seed = startSeed >>> 0;
  const seedLog: number[] = [];
  const app = createApp({
    secret: SECRET,
    sites: SITES,
    widgetPath: FIXTURE_PATH,
    now: () => now,
    randomSeed: () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      seedLog.push(seed);
      return seed;
    },
    ...override,
  });
  return { app, advance: (ms) => (now += ms), now: () => now, seedLog };
}

function postJson(app: Hono, path: string, body: unknown): Promise<Response> {
  return Promise.resolve(
    app.request(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: 'http://localhost:3000' },
      body: JSON.stringify(body),
    }),
  );
}

function postForm(app: Hono, path: string, fields: Record<string, string>): Promise<Response> {
  return Promise.resolve(
    app.request(path, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(fields).toString(),
    }),
  );
}

async function jsonBody<T = Record<string, unknown>>(res: Response): Promise<T> {
  return (await res.json()) as T;
}

interface StartBody {
  session_id: string;
  session_token: string;
  site: { site_key: string; name: string; min_iq: number };
  config: { min_items: number; max_items: number; result_ttl_seconds: number };
  item: ClientItem;
}

async function solve(t: TestApp, siteKey: string, mode: 'correct' | 'wrong') {
  const startRes = await postJson(t.app, '/api/v1/session/start', { site_key: siteKey });
  expect(startRes.status).toBe(200);
  const start = (await startRes.json()) as StartBody;
  let token = start.session_token;
  let item = start.item;
  let cursor = t.seedLog.length - 1;

  for (let n = 0; n < 9; n++) {
    const puzzle = generatePuzzle(item.type, item.tier, t.seedLog[cursor] as number);
    t.advance(4000);
    const res = await postJson(t.app, '/api/v1/session/next', {
      session_token: token,
      item_id: item.id,
      answer_index: mode === 'correct' ? puzzle.correctIndex : (puzzle.correctIndex + 1) % 4,
      telemetry: { pointer_events: 12 + n },
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    if (body.done === true) {
      return { start, final: body as { done: true; token: string; result: Record<string, unknown> } };
    }
    token = body.session_token as string;
    item = body.item as ClientItem;
    cursor += 1;
  }
  throw new Error('session did not finish');
}

describe('server config helpers', () => {
  test('loadSiteConfigs falls back to demo sites and parses IQAPTCHA_SITES', () => {
    const demo = loadSiteConfigs({});
    expect(demo).toEqual(DEMO_SITES.map((s) => ({ ...s })));
    expect(demo.map((s) => s.minIq)).toEqual([100, 110, 120, 130]);

    const custom = loadSiteConfigs({
      IQAPTCHA_SITES: JSON.stringify([
        { siteKey: 'k1', secretKey: 'secret_1_long_enough', name: 'Site One', minIq: 115 },
        { site_key: 'k2', secret_key: 'secret_2_long_enough', name: 'Site Two', min_iq: 125 },
      ]),
    });
    expect(custom).toEqual([
      { siteKey: 'k1', secretKey: 'secret_1_long_enough', name: 'Site One', minIq: 115 },
      { siteKey: 'k2', secretKey: 'secret_2_long_enough', name: 'Site Two', minIq: 125 },
    ]);
    expect(() => loadSiteConfigs({ IQAPTCHA_SITES: 'not json' })).toThrow();
    expect(() => loadSiteConfigs({ IQAPTCHA_SITES: '{}' })).toThrow();
    expect(() => loadSiteConfigs({ IQAPTCHA_SITES: '[]' })).toThrow();
    expect(() => loadSiteConfigs({ IQAPTCHA_SITES: JSON.stringify([{ siteKey: 'k', secretKey: 'short', name: 'n', minIq: 100 }]) })).toThrow();
    expect(() => loadSiteConfigs({ IQAPTCHA_SITES: JSON.stringify([{ siteKey: 'k', secretKey: 'long_enough_secret', name: 'n', minIq: 100.5 }]) })).toThrow();
  });

  test('resolveMasterSecret uses a dev default only when unset', () => {
    expect(resolveMasterSecret({})).toEqual({ secret: DEV_SECRET, isDevDefault: true });
    expect(resolveMasterSecret({ IQAPTCHA_SECRET: '0123456789abcdef-production' })).toEqual({
      secret: '0123456789abcdef-production',
      isDevDefault: false,
    });
    expect(() => resolveMasterSecret({ IQAPTCHA_SECRET: 'short' })).toThrow();
  });

  test('createApp requires an engine or secret + sites', () => {
    expect(() => createApp({})).toThrow();
    expect(() => createApp({ secret: SECRET })).toThrow();
    expect(() => createApp({ sites: SITES })).toThrow();
    expect(DEFAULT_WIDGET_PATH.endsWith('packages/widget/dist/iqaptcha.js')).toBe(true);
    expect(SERVICE_VERSION).toBe('0.1.0');
  });
});

describe('Hono API — meta, CORS and widget bundle', () => {
  test('GET /, /health and 404', async () => {
    const { app } = makeTestApp();
    const root = await app.request('/');
    expect(root.status).toBe(200);
    const rootBody = (await root.json()) as { name: string; endpoints: Record<string, string> };
    expect(rootBody.name).toBe('iqaptcha');
    expect(rootBody.endpoints.siteverify).toBe('POST /api/v1/siteverify');
    expect(rootBody.endpoints.widget).toBe('GET /widget.js');

    const health = await app.request('/health');
    expect(health.status).toBe(200);
    expect(await health.json()).toEqual({ ok: true, service: 'iqaptcha', version: '0.1.0' });

    const missing = await app.request('/api/v1/does-not-exist');
    expect(missing.status).toBe(404);
    expect(await missing.json()).toEqual({ error: 'not-found', message: 'No route for GET /api/v1/does-not-exist' });
  });

  test('GET /widget.js serves the bundle with caching and CORS headers', async () => {
    const { app } = makeTestApp();
    const res = await app.request('/widget.js');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/javascript');
    expect(res.headers.get('cache-control')).toContain('public');
    expect(res.headers.get('access-control-allow-origin')).toBe('*');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(await res.text()).toBe(FIXTURE_CODE);
  });

  test('GET /widget.js returns 503 with a helpful message when the bundle is missing', async () => {
    const { app } = makeTestApp({ widgetPath: FIXTURE_PATH + '.does-not-exist' });
    const res = await app.request('/widget.js');
    expect(res.status).toBe(503);
    const body = (await res.json()) as { error: string; message: string };
    expect(body.error).toBe('widget-not-built');
    expect(body.message).toContain('build:widget');
  });

  test('CORS: preflight and actual API responses carry the allowed origin', async () => {
    const { app } = makeTestApp();
    const preflight = await app.request('/api/v1/session/start', {
      method: 'OPTIONS',
      headers: {
        origin: 'http://localhost:3000',
        'access-control-request-method': 'POST',
        'access-control-request-headers': 'content-type',
      },
    });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get('access-control-allow-origin')).toBe('*');
    expect(preflight.headers.get('access-control-allow-methods')).toContain('POST');

    const start = await postJson(app, '/api/v1/session/start', { site_key: 'api_test_110' });
    expect(start.headers.get('access-control-allow-origin')).toBe('*');

    const restricted = makeTestApp({ allowedOrigins: 'https://club.example' });
    const res = await restricted.app.request('/api/v1/session/start', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: 'https://club.example' },
      body: JSON.stringify({ site_key: 'api_test_110' }),
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('access-control-allow-origin')).toBe('https://club.example');
  });
});

describe('Hono API — session endpoints', () => {
  test('start validates input and returns a hardened session payload', async () => {
    const { app } = makeTestApp();

    const noBody = await app.request('/api/v1/session/start', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{oops' });
    expect(noBody.status).toBe(400);
    expect((await jsonBody(noBody)).error).toBe('invalid-body');

    const arrayBody = await postJson(app, '/api/v1/session/start', [1, 2, 3]);
    expect(arrayBody.status).toBe(400);

    const missing = await postJson(app, '/api/v1/session/start', {});
    expect(missing.status).toBe(400);
    expect((await jsonBody(missing)).error).toBe('missing-site-key');

    const unknown = await postJson(app, '/api/v1/session/start', { site_key: 'nope' });
    expect(unknown.status).toBe(400);
    const unknownBody = (await unknown.json()) as { error: string; message: string };
    expect(unknownBody.error).toBe('invalid-site-key');
    expect(unknownBody.message.length).toBeGreaterThan(5);

    const ok = await postJson(app, '/api/v1/session/start', { site_key: 'api_test_110' });
    expect(ok.status).toBe(200);
    const body = (await ok.json()) as StartBody;
    expect(body.session_id).toMatch(/^ses_/);
    expect(body.session_token.startsWith('iqs1.')).toBe(true);
    expect(body.site).toEqual({ site_key: 'api_test_110', name: 'API Club', min_iq: 110 });
    expect(body.config).toEqual({ min_items: 5, max_items: 7, result_ttl_seconds: 600 });
    expect(body.item.number).toBe(1);
    expect(body.item.tier).toBe(4);
    expect(body.item.options.length).toBe(4);
    expect(JSON.stringify(body.item)).not.toContain('correctIndex');
    expect(JSON.stringify(body.item)).not.toContain('seed');
    expect(body.item.stem_svg.startsWith('<svg')).toBe(true);
  });

  test('next rejects malformed bodies, wrong items, bad indices and replayed state', async () => {
    const t = makeTestApp();
    const startRes = await postJson(t.app, '/api/v1/session/start', { site_key: 'api_test_110' });
    const start = (await startRes.json()) as StartBody;
    const token0 = start.session_token;
    const item0 = start.item;
    let cursor = t.seedLog.length - 1;

    const badBody = await t.app.request('/api/v1/session/next', { method: 'POST', headers: { 'content-type': 'application/json' }, body: 'nope' });
    expect(badBody.status).toBe(400);
    expect((await jsonBody(badBody)).error).toBe('invalid-body');

    const noSession = await postJson(t.app, '/api/v1/session/next', { item_id: item0.id, answer_index: 0 });
    expect(noSession.status).toBe(400);
    expect((await jsonBody(noSession)).error).toBe('invalid-session');

    const garbage = await postJson(t.app, '/api/v1/session/next', { session_token: 'iqs1.aaa.bbb.ccc', item_id: item0.id, answer_index: 0 });
    expect(garbage.status).toBe(400);
    expect((await jsonBody(garbage)).error).toBe('invalid-session');

    const wrongItem = await postJson(t.app, '/api/v1/session/next', { session_token: token0, item_id: 'itm_wrong', answer_index: 0 });
    expect(wrongItem.status).toBe(400);
    expect((await jsonBody(wrongItem)).error).toBe('invalid-item');

    for (const bad of [4, -1, 1.5, '1', null as unknown as undefined]) {
      if (bad === undefined) continue;
      if (bad === null) continue;
      const res = await postJson(t.app, '/api/v1/session/next', { session_token: token0, item_id: item0.id, answer_index: bad });
      expect(res.status).toBe(400);
      expect((await jsonBody(res)).error).toBe('invalid-answer');
    }
    const undefinedAnswer = await postJson(t.app, '/api/v1/session/next', { session_token: token0, item_id: item0.id });
    expect(undefinedAnswer.status).toBe(400);
    expect((await jsonBody(undefinedAnswer)).error).toBe('invalid-answer');

    // A valid first answer succeeds; the token is now consumed.
    const p0 = generatePuzzle(item0.type, item0.tier, t.seedLog[cursor] as number);
    t.advance(4000);
    const first = await postJson(t.app, '/api/v1/session/next', {
      session_token: token0,
      item_id: item0.id,
      answer_index: p0.correctIndex,
      response_time_ms: 3980,
      telemetry: { pointer_events: 30, key_events: 0, leave_events: 0 },
    });
    expect(first.status).toBe(200);
    const firstBody = (await first.json()) as Record<string, unknown>;
    expect(firstBody.done).toBe(false);
    expect(firstBody.session_token).not.toBe(token0);
    expect((firstBody.progress as { answered: number; max_items: number }).answered).toBe(1);
    expect((firstBody.progress as { max_items: number }).max_items).toBe(7);
    expect((firstBody.item as ClientItem).number).toBe(2);

    const replay = await postJson(t.app, '/api/v1/session/next', { session_token: token0, item_id: item0.id, answer_index: p0.correctIndex });
    expect(replay.status).toBe(409);
    expect((await jsonBody(replay)).error).toBe('session-already-used');
  });

  test('expired session returns 410 session-expired', async () => {
    const t = makeTestApp();
    const startRes = await postJson(t.app, '/api/v1/session/start', { site_key: 'api_test_110' });
    const start = (await startRes.json()) as StartBody;
    t.advance(15 * 60 * 1000 + 1);
    const res = await postJson(t.app, '/api/v1/session/next', { session_token: start.session_token, item_id: start.item.id, answer_index: 0 });
    expect(res.status).toBe(410);
    expect((await jsonBody(res)).error).toBe('session-expired');
  });

  test('payloads larger than 64 KB are rejected with 413', async () => {
    const { app } = makeTestApp();
    const res = await app.request('/api/v1/session/start', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'content-length': String(70 * 1024) },
      body: JSON.stringify({ site_key: 'api_test_110' }),
    });
    expect(res.status).toBe(413);
    expect((await jsonBody(res)).error).toBe('payload-too-large');
  });
});

describe('Hono API — end-to-end adaptive flow and siteverify', () => {
  test('all-correct flow: adaptive items → signed token → JSON siteverify → single-use replay', async () => {
    const t = makeTestApp({}, 1001);
    const { start, final } = await solve(t, 'api_test_110', 'correct');
    expect(final.done).toBe(true);
    expect(final.token.startsWith('iqr1.')).toBe(true);
    expect(final.result.integrity).toBe('passed');
    expect(final.result.iq_score as number).toBeGreaterThan(140);
    expect(final.result.passed_threshold).toBe(true);
    expect(final.result.min_iq).toBe(110);
    expect(start.site.min_iq).toBe(110);

    const verifyRes = await postJson(t.app, '/api/v1/siteverify', {
      secret: 'api_test_secret_110_abcdefgh',
      response: final.token,
    });
    expect(verifyRes.status).toBe(200);
    const verified = (await verifyRes.json()) as Record<string, unknown>;
    expect(verified.success).toBe(true);
    expect(verified.passed_threshold).toBe(true);
    expect(verified.iq_score).toBe(final.result.iq_score);
    expect(verified.percentile).toBe(final.result.percentile);
    expect(verified.confidence_interval).toEqual(final.result.confidence_interval);
    expect(verified.subscores).toEqual(final.result.subscores);
    expect(verified.integrity).toBe('passed');
    expect(verified.integrity_flags).toEqual([]);
    expect(verified.min_iq).toBe(110);
    expect(verified.site_key).toBe('api_test_110');
    expect(verified.site_name).toBe('API Club');
    expect(verified.error_codes).toEqual([]);
    expect(typeof verified.challenge_ts).toBe('string');

    // Second use, this time form-urlencoded like a classic reCAPTCHA backend call.
    const replayRes = await postForm(t.app, '/api/v1/siteverify', {
      secret: 'api_test_secret_110_abcdefgh',
      response: final.token,
    });
    expect(replayRes.status).toBe(200);
    const replay = (await replayRes.json()) as Record<string, unknown>;
    expect(replay.success).toBe(false);
    expect(replay.passed_threshold).toBe(false);
    expect(replay.iq_score).toBeNull();
    expect(replay.error_codes).toEqual(['token-already-used']);
  });

  test('threshold is enforced per site: high score passes 110 but fails 170; low score fails 100', async () => {
    const high = makeTestApp({}, 2002);
    const a = await solve(high, 'api_test_170', 'correct');
    expect(a.final.result.iq_score as number).toBeGreaterThan(130);
    expect(a.final.result.passed_threshold).toBe(false);
    const verifyHigh = (await (
      await postJson(high.app, '/api/v1/siteverify', { secret: 'api_test_secret_170_abcdefgh', response: a.final.token })
    ).json()) as Record<string, unknown>;
    expect(verifyHigh.success).toBe(true);
    expect(verifyHigh.passed_threshold).toBe(false);
    expect(verifyHigh.iq_score).toBe(a.final.result.iq_score);
    expect(verifyHigh.min_iq).toBe(170);

    const low = makeTestApp({}, 3003);
    const b = await solve(low, 'api_test_100', 'wrong');
    expect(b.final.result.iq_score as number).toBeLessThan(85);
    expect(b.final.result.passed_threshold).toBe(false);
    const verifyLow = (await (
      await postJson(low.app, '/api/v1/siteverify', { secret: 'api_test_secret_100_abcdefgh', response: b.final.token })
    ).json()) as Record<string, unknown>;
    expect(verifyLow.success).toBe(true);
    expect(verifyLow.passed_threshold).toBe(false);
    expect(verifyLow.integrity).toBe('passed');
    expect(verifyLow.iq_score).toBe(b.final.result.iq_score);
  });

  test('siteverify error codes: missing fields, invalid secret, invalid token, expired token', async () => {
    const t = makeTestApp({}, 4004);

    const missingSecret = await postJson(t.app, '/api/v1/siteverify', { response: 'x' });
    expect(missingSecret.status).toBe(200);
    expect(((await missingSecret.json()) as Record<string, unknown>).error_codes).toEqual(['missing-input-secret']);

    const missingResponse = await postForm(t.app, '/api/v1/siteverify', { secret: 'api_test_secret_110_abcdefgh' });
    expect(missingResponse.status).toBe(200);
    expect(((await missingResponse.json()) as Record<string, unknown>).error_codes).toEqual(['missing-input-response']);

    const wrongSecret = await postJson(t.app, '/api/v1/siteverify', { secret: 'not-the-right-secret', response: 'iqr1.aaaa.bbbb' });
    expect(((await wrongSecret.json()) as Record<string, unknown>).error_codes).toEqual(['invalid-input-secret']);

    const badToken = await postJson(t.app, '/api/v1/siteverify', { secret: 'api_test_secret_110_abcdefgh', response: 'garbage' });
    const badBody = (await badToken.json()) as Record<string, unknown>;
    expect(badBody.success).toBe(false);
    expect(badBody.error_codes).toEqual(['invalid-token']);

    // Expired result token
    const solved = await solve(t, 'api_test_110', 'correct');
    t.advance(10 * 60 * 1000 + 1);
    const expired = await postJson(t.app, '/api/v1/siteverify', { secret: 'api_test_secret_110_abcdefgh', response: solved.final.token });
    const expiredBody = (await expired.json()) as Record<string, unknown>;
    expect(expiredBody.success).toBe(false);
    expect(expiredBody.error_codes).toEqual(['token-expired']);
    expect(expiredBody.iq_score).toBeNull();
  });

  test('integrity invalidation flows through the API and is rejected by siteverify', async () => {
    const t = makeTestApp({}, 5005);
    const startRes = await postJson(t.app, '/api/v1/session/start', { site_key: 'api_test_110' });
    const start = (await startRes.json()) as StartBody;
    let cursor = t.seedLog.length - 1;

    const p0 = generatePuzzle(start.item.type, start.item.tier, t.seedLog[cursor] as number);
    t.advance(4000);
    const first = await postJson(t.app, '/api/v1/session/next', {
      session_token: start.session_token,
      item_id: start.item.id,
      answer_index: p0.correctIndex,
      telemetry: { leave_events: 1, synthetic_events: 0, pointer_events: 40 },
    });
    expect(first.status).toBe(200);
    const firstBody = (await first.json()) as Record<string, unknown>;
    expect(firstBody.done).toBe(false);

    const token1 = firstBody.session_token as string;
    const item1 = firstBody.item as ClientItem;
    cursor += 1;
    const p1 = generatePuzzle(item1.type, item1.tier, t.seedLog[cursor] as number);
    t.advance(3500);
    const second = await postJson(t.app, '/api/v1/session/next', {
      session_token: token1,
      item_id: item1.id,
      answer_index: p1.correctIndex,
      telemetry: { leave_events: 2, synthetic_events: 0, pointer_events: 80 },
    });
    expect(second.status).toBe(200);
    const secondBody = (await second.json()) as {
      done: boolean;
      token: string;
      result: { integrity: string; integrity_flags: string[]; iq_score: number | null; passed_threshold: boolean };
    };
    expect(secondBody.done).toBe(true);
    expect(secondBody.result.integrity).toBe('failed');
    expect(secondBody.result.integrity_flags).toEqual(['left_test', 'left_test_multiple']);
    expect(secondBody.result.iq_score).toBeNull();
    expect(secondBody.result.passed_threshold).toBe(false);

    const verify = (await (
      await postJson(t.app, '/api/v1/siteverify', { secret: 'api_test_secret_110_abcdefgh', response: secondBody.token })
    ).json()) as Record<string, unknown>;
    expect(verify.success).toBe(false);
    expect(verify.passed_threshold).toBe(false);
    expect(verify.integrity).toBe('failed');
    expect(verify.integrity_flags).toEqual(['left_test', 'left_test_multiple']);
    expect(verify.error_codes).toEqual(['integrity-failed']);
  });
});
