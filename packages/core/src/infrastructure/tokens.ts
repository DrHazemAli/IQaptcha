import {
  aesGcmDecrypt,
  aesGcmEncrypt,
  base64UrlToBytes,
  bytesToBase64Url,
  deriveKeys,
  fromUtf8,
  hmacSha256,
  randomBytes,
  timingSafeEqual,
  utf8,
} from './crypto';

export type TokenErrorCode = 'malformed' | 'bad-signature' | 'expired';

export class TokenError extends Error {
  readonly code: TokenErrorCode;
  constructor(code: TokenErrorCode) {
    super(`token ${code}`);
    this.name = 'TokenError';
    this.code = code;
  }
}

const SESSION_PREFIX = 'iqs1';
const RESULT_PREFIX = 'iqr1';
const B64URL_RE = /^[A-Za-z0-9_-]+$/;

function decodePart(part: string | undefined): Uint8Array {
  if (!part || !B64URL_RE.test(part)) throw new TokenError('malformed');
  try {
    return base64UrlToBytes(part);
  } catch {
    throw new TokenError('malformed');
  }
}

function parsePayload(bytes: Uint8Array): Record<string, unknown> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(fromUtf8(bytes));
  } catch {
    throw new TokenError('malformed');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new TokenError('malformed');
  const payload = parsed as Record<string, unknown>;
  if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp)) throw new TokenError('malformed');
  return payload;
}

/**
 * Seal session state: AES-256-GCM ciphertext (confidentiality + AEAD) wrapped in an
 * explicit HMAC-SHA256 (encrypt-then-MAC). Format: iqs1.<iv>.<ciphertext>.<mac>.
 * The payload's `exp` (epoch ms) is checked by openSessionToken.
 */
export async function sealSessionToken(payload: object, secret: string): Promise<string> {
  const keys = await deriveKeys(secret);
  const iv = randomBytes(12);
  const ivB64 = bytesToBase64Url(iv);
  const ciphertext = await aesGcmEncrypt(keys.sessionAesKey, iv, utf8(JSON.stringify(payload)), utf8(SESSION_PREFIX));
  const ctB64 = bytesToBase64Url(ciphertext);
  const mac = await hmacSha256(keys.sessionMacKey, utf8(`${SESSION_PREFIX}.${ivB64}.${ctB64}`));
  return `${SESSION_PREFIX}.${ivB64}.${ctB64}.${bytesToBase64Url(mac)}`;
}

/** Verify MAC, decrypt and parse a session token. Throws TokenError. */
export async function openSessionToken<T extends { exp: number }>(token: string, secret: string, nowMs: number): Promise<T> {
  if (typeof token !== 'string' || token.length > 16_000) throw new TokenError('malformed');
  const parts = token.split('.');
  if (parts.length !== 4 || parts[0] !== SESSION_PREFIX) throw new TokenError('malformed');
  const ivB64 = parts[1] as string;
  const ctB64 = parts[2] as string;
  const macB64 = parts[3] as string;
  const iv = decodePart(ivB64);
  const ciphertext = decodePart(ctB64);
  const givenMac = decodePart(macB64);
  if (iv.length !== 12) throw new TokenError('malformed');

  const keys = await deriveKeys(secret);
  const expectedMac = await hmacSha256(keys.sessionMacKey, utf8(`${SESSION_PREFIX}.${ivB64}.${ctB64}`));
  if (!timingSafeEqual(givenMac, expectedMac)) throw new TokenError('bad-signature');

  let plaintext: Uint8Array;
  try {
    plaintext = await aesGcmDecrypt(keys.sessionAesKey, iv, ciphertext, utf8(SESSION_PREFIX));
  } catch {
    throw new TokenError('malformed');
  }
  const payload = parsePayload(plaintext);
  if ((payload.exp as number) <= nowMs) throw new TokenError('expired');
  return payload as T;
}

/**
 * Sign a public result token. Format: iqr1.<base64url(json)>.<hmac>.
 * Result tokens are readable but tamper-evident; they contain no secrets.
 */
export async function signResultToken(payload: object, secret: string): Promise<string> {
  const keys = await deriveKeys(secret);
  const body = bytesToBase64Url(utf8(JSON.stringify(payload)));
  const mac = await hmacSha256(keys.resultMacKey, utf8(`${RESULT_PREFIX}.${body}`));
  return `${RESULT_PREFIX}.${body}.${bytesToBase64Url(mac)}`;
}

/** Verify an HMAC-signed result token. Throws TokenError. */
export async function verifyResultToken<T extends { exp: number }>(token: string, secret: string, nowMs: number): Promise<T> {
  if (typeof token !== 'string' || token.length > 16_000) throw new TokenError('malformed');
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== RESULT_PREFIX) throw new TokenError('malformed');
  const body = parts[1] as string;
  const givenMac = decodePart(parts[2]);
  const keys = await deriveKeys(secret);
  const expectedMac = await hmacSha256(keys.resultMacKey, utf8(`${RESULT_PREFIX}.${body}`));
  if (!timingSafeEqual(givenMac, expectedMac)) throw new TokenError('bad-signature');
  const payload = parsePayload(decodePart(body));
  if ((payload.exp as number) <= nowMs) throw new TokenError('expired');
  return payload as T;
}
