import { NextResponse } from 'next/server';

const API_URL = (process.env.IQAPTCHA_API_URL ?? process.env.NEXT_PUBLIC_IQAPTCHA_API_URL ?? 'http://localhost:8787').replace(/\/+$/, '');

/**
 * Server-only mapping of public demo site keys -> private secrets.
 * In a real deployment these come from your secret manager / environment; they must never
 * be imported into a client component. Override with IQAPTCHA_SECRET_100..130 when your API
 * server uses different demo secrets.
 */
const SITE_SECRETS: Record<string, string> = {
  iqaptcha_demo_100: process.env.IQAPTCHA_SECRET_100 ?? 'iqaptcha_demo_secret_100',
  iqaptcha_demo_110: process.env.IQAPTCHA_SECRET_110 ?? 'iqaptcha_demo_secret_110',
  iqaptcha_demo_120: process.env.IQAPTCHA_SECRET_120 ?? 'iqaptcha_demo_secret_120',
  iqaptcha_demo_130: process.env.IQAPTCHA_SECRET_130 ?? 'iqaptcha_demo_secret_130',
};

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Request body must be JSON.' }, { status: 400 });
  }
  const { token, siteKey } = (body ?? {}) as { token?: unknown; siteKey?: unknown };
  if (typeof token !== 'string' || token.length === 0 || token.length > 16_000) {
    return NextResponse.json({ ok: false, error: 'Missing or malformed token.' }, { status: 400 });
  }
  if (typeof siteKey !== 'string' || !Object.hasOwn(SITE_SECRETS, siteKey)) {
    return NextResponse.json({ ok: false, error: 'Unknown playground site.' }, { status: 400 });
  }
  const secret = SITE_SECRETS[siteKey] as string;

  try {
    const upstream = await fetch(`${API_URL}/api/v1/siteverify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret, response: token }),
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
    if (!upstream.ok) {
      return NextResponse.json(
        { ok: false, error: `The IQaptcha API answered with HTTP ${upstream.status}.` },
        { status: 502 },
      );
    }
    const verification: unknown = await upstream.json();
    if (!verification || typeof verification !== 'object') {
      return NextResponse.json({ ok: false, error: 'The IQaptcha API returned an unexpected response.' }, { status: 502 });
    }
    // The host backend is the only place that decides what to do with this result.
    return NextResponse.json({ ok: true, verification }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json(
      {
        ok: false,
        error: `Could not reach the IQaptcha API at ${API_URL}. Start it with \`bun run dev:server\` and try again.`,
      },
      { status: 502 },
    );
  }
}
