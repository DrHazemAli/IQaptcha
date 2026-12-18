/**
 * Web Crypto primitives shared by the token layer. Uses only globalThis.crypto / btoa / atob
 * so it runs unchanged in Bun, Node 20+, Deno, Cloudflare Workers and browsers.
 */

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function utf8(text: string): Uint8Array {
  return encoder.encode(text);
}

/** Copy any Uint8Array view into a plain ArrayBuffer accepted by Web Crypto in every TS lib configuration. */
function webBuffer(data: Uint8Array): ArrayBuffer {
  return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
}

export function fromUtf8(bytes: Uint8Array): string {
  return decoder.decode(bytes);
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function base64UrlToBytes(input: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]*$/.test(input)) throw new Error('invalid base64url');
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (input.length % 4)) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

export function randomBytes(length: number): Uint8Array {
  const out = new Uint8Array(length);
  crypto.getRandomValues(out);
  return out;
}

export function randomHex(byteLength = 16): string {
  let out = '';
  for (const b of randomBytes(byteLength)) out += b.toString(16).padStart(2, '0');
  return out;
}

export function randomUint32(): number {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0] as number;
}

export async function sha256(data: Uint8Array): Promise<Uint8Array> {
  const digest = await crypto.subtle.digest('SHA-256', webBuffer(data));
  return new Uint8Array(digest);
}

export async function hmacSha256(key: Uint8Array, data: Uint8Array): Promise<Uint8Array> {
  const cryptoKey = await crypto.subtle.importKey('raw', webBuffer(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', cryptoKey, webBuffer(data));
  return new Uint8Array(sig);
}

/** Constant-time byte comparison (length is not secret). */
export function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  const len = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < len; i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0;
}

export function timingSafeEqualString(a: string, b: string): boolean {
  return timingSafeEqual(utf8(a), utf8(b));
}

export interface DerivedKeys {
  sessionAesKey: CryptoKey;
  sessionMacKey: Uint8Array;
  resultMacKey: Uint8Array;
}

const HKDF_SALT = 'iqaptcha/v1';
const keyCache = new Map<string, Promise<DerivedKeys>>();

async function deriveBits(secret: string, info: string): Promise<Uint8Array> {
  const baseKey = await crypto.subtle.importKey('raw', webBuffer(utf8(secret)), 'HKDF', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'HKDF', hash: 'SHA-256', salt: webBuffer(utf8(HKDF_SALT)), info: webBuffer(utf8(info)) },
    baseKey,
    256,
  );
  return new Uint8Array(bits);
}

/** Derive independent AES-GCM and HMAC keys from the master secret. Cached per secret (process memory only). */
export function deriveKeys(secret: string): Promise<DerivedKeys> {
  if (typeof secret !== 'string' || secret.length < 16) {
    throw new Error('IQaptcha secret must be at least 16 characters');
  }
  let cached = keyCache.get(secret);
  if (!cached) {
    cached = (async () => {
      const [enc, sessionMac, resultMac] = await Promise.all([
        deriveBits(secret, 'iqaptcha:session:enc'),
        deriveBits(secret, 'iqaptcha:session:mac'),
        deriveBits(secret, 'iqaptcha:result:mac'),
      ]);
      const sessionAesKey = await crypto.subtle.importKey('raw', webBuffer(enc), { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
      return { sessionAesKey, sessionMacKey: sessionMac, resultMacKey: resultMac };
    })();
    keyCache.set(secret, cached);
    cached.catch(() => keyCache.delete(secret));
  }
  return cached;
}

export async function aesGcmEncrypt(key: CryptoKey, iv: Uint8Array, plaintext: Uint8Array, aad: Uint8Array): Promise<Uint8Array> {
  const ct = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: webBuffer(iv), additionalData: webBuffer(aad), tagLength: 128 },
    key,
    webBuffer(plaintext),
  );
  return new Uint8Array(ct);
}

export async function aesGcmDecrypt(key: CryptoKey, iv: Uint8Array, ciphertext: Uint8Array, aad: Uint8Array): Promise<Uint8Array> {
  const pt = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: webBuffer(iv), additionalData: webBuffer(aad), tagLength: 128 },
    key,
    webBuffer(ciphertext),
  );
  return new Uint8Array(pt);
}
