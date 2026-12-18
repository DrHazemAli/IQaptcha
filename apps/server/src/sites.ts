import type { SiteConfig } from '@iqaptcha/core';

/**
 * Built-in demo sites. These keys/secrets are public and ONLY for local development and the
 * bundled playground. Override them with IQAPTCHA_SITES in any real deployment.
 */
export const DEMO_SITES: readonly SiteConfig[] = [
  { siteKey: 'iqaptcha_demo_100', secretKey: 'iqaptcha_demo_secret_100', name: 'Open Lab', minIq: 100 },
  { siteKey: 'iqaptcha_demo_110', secretKey: 'iqaptcha_demo_secret_110', name: 'The 110 Club', minIq: 110 },
  { siteKey: 'iqaptcha_demo_120', secretKey: 'iqaptcha_demo_secret_120', name: 'The 120 Circle', minIq: 120 },
  { siteKey: 'iqaptcha_demo_130', secretKey: 'iqaptcha_demo_secret_130', name: 'The 130 Lounge', minIq: 130 },
];

/** Development-only master secret. Never use in production. */
export const DEV_SECRET = 'iqaptcha-dev-secret-change-me-in-production';

function parseSitesJson(raw: string): SiteConfig[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('IQAPTCHA_SITES must be valid JSON (an array of site objects)');
  }
  if (!Array.isArray(parsed)) throw new Error('IQAPTCHA_SITES must be a JSON array');
  return parsed.map((entry, index) => {
    if (!entry || typeof entry !== 'object') throw new Error(`IQAPTCHA_SITES[${index}] must be an object`);
    const e = entry as Record<string, unknown>;
    const siteKey = typeof e.siteKey === 'string' ? e.siteKey : typeof e.site_key === 'string' ? e.site_key : '';
    const secretKey = typeof e.secretKey === 'string' ? e.secretKey : typeof e.secret_key === 'string' ? e.secret_key : '';
    const name = typeof e.name === 'string' ? e.name : '';
    const minIq = typeof e.minIq === 'number' ? e.minIq : typeof e.min_iq === 'number' ? e.min_iq : NaN;
    if (!siteKey) throw new Error(`IQAPTCHA_SITES[${index}].siteKey is required`);
    if (secretKey.length < 8) throw new Error(`IQAPTCHA_SITES[${index}].secretKey must be at least 8 characters`);
    if (!name) throw new Error(`IQAPTCHA_SITES[${index}].name is required`);
    if (!Number.isInteger(minIq) || minIq < 40 || minIq > 180) {
      throw new Error(`IQAPTCHA_SITES[${index}].minIq must be an integer in 40..180`);
    }
    return { siteKey, secretKey, name, minIq };
  });
}

/**
 * Site registry from the environment:
 *  - IQAPTCHA_SITES unset  -> built-in demo sites (development convenience)
 *  - IQAPTCHA_SITES set    -> JSON array [{ siteKey, secretKey, name, minIq }] (replaces demo sites)
 */
export function loadSiteConfigs(env: Record<string, string | undefined> = process.env): SiteConfig[] {
  const raw = env.IQAPTCHA_SITES?.trim();
  if (!raw) return DEMO_SITES.map((s) => ({ ...s }));
  const sites = parseSitesJson(raw);
  if (sites.length === 0) throw new Error('IQAPTCHA_SITES must contain at least one site');
  return sites;
}

export function resolveMasterSecret(env: Record<string, string | undefined> = process.env): { secret: string; isDevDefault: boolean } {
  const raw = env.IQAPTCHA_SECRET;
  if (!raw || raw.trim().length === 0) return { secret: DEV_SECRET, isDevDefault: true };
  if (raw.length < 16) throw new Error('IQAPTCHA_SECRET must be at least 16 characters');
  return { secret: raw, isDevDefault: raw === DEV_SECRET };
}
