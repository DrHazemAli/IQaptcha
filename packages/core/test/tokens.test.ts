import { describe, expect, test } from 'bun:test';
import {
  MemoryReplayStore,
  TokenError,
  openSessionToken,
  sealSessionToken,
  signResultToken,
  verifyResultToken,
} from '../src/index';

const SECRET = 'test-master-secret-0123456789-abcdef';
const OTHER_SECRET = 'another-master-secret-9876543210-zyxw';
const NOW = 1_800_000_000_000;

async function expectTokenError(promise: Promise<unknown>, code: string): Promise<void> {
  try {
    await promise;
    throw new Error('expected token error');
  } catch (err) {
    expect(err).toBeInstanceOf(TokenError);
    expect((err as TokenError).code).toBe(code as TokenError['code']);
  }
}

describe('session state token (encrypt-then-MAC)', () => {
  const state = {
    v: 1,
    sid: 'ses_abc',
    siteKey: 'site_public_key_123',
    iat: NOW,
    exp: NOW + 900_000,
    nonce: 'nonce-123',
    secretAnswer: 3,
    responses: [{ b: 0.25, correct: true }],
  };

  test('round-trips state and is opaque (no readable payload)', async () => {
    const token = await sealSessionToken(state, SECRET);
    const parts = token.split('.');
    expect(parts.length).toBe(4);
    expect(parts[0]).toBe('iqs1');

    // None of the payload appears in plaintext or in a decodable base64url body.
    expect(token).not.toContain('site_public_key_123');
    expect(token).not.toContain('secretAnswer');
    const decodedCiphertext = Buffer.from(parts[2] as string, 'base64url').toString('latin1');
    expect(decodedCiphertext).not.toContain('secretAnswer');
    expect(decodedCiphertext).not.toContain('ses_abc');

    const opened = await openSessionToken<typeof state>(token, SECRET, NOW + 1000);
    expect(opened).toEqual(state);
  });

  test('fresh IV: sealing the same state twice yields different tokens that both open', async () => {
    const a = await sealSessionToken(state, SECRET);
    const b = await sealSessionToken(state, SECRET);
    expect(a).not.toBe(b);
    expect((await openSessionToken<typeof state>(a, SECRET, NOW)).sid).toBe('ses_abc');
    expect((await openSessionToken<typeof state>(b, SECRET, NOW)).sid).toBe('ses_abc');
  });

  test('tampering with any part is rejected', async () => {
    const token = await sealSessionToken(state, SECRET);
    const [prefix, iv, ct, mac] = token.split('.') as [string, string, string, string];
    const flip = (part: string): string => {
      const chars = part.split('');
      const idx = 4;
      const c = chars[idx] as string;
      chars[idx] = c === 'A' ? 'B' : 'A';
      return chars.join('');
    };
    await expectTokenError(openSessionToken(`${prefix}.${flip(iv)}.${ct}.${mac}`, SECRET, NOW), 'bad-signature');
    await expectTokenError(openSessionToken(`${prefix}.${iv}.${flip(ct)}.${mac}`, SECRET, NOW), 'bad-signature');
    await expectTokenError(openSessionToken(`${prefix}.${flip(ct)}.${mac}`, SECRET, NOW), 'malformed');
    await expectTokenError(openSessionToken(`${prefix}.${iv}.${ct}.${flip(mac)}`, SECRET, NOW), 'bad-signature');
    await expectTokenError(openSessionToken(`iqs1.${iv}.${ct}.${mac}`, OTHER_SECRET, NOW), 'bad-signature');
    // Swap ciphertext from a different sealed token under the original MAC
    const other = await sealSessionToken({ ...state, secretAnswer: 0 }, SECRET);
    const otherCt = other.split('.')[2] as string;
    await expectTokenError(openSessionToken(`${prefix}.${iv}.${otherCt}.${mac}`, SECRET, NOW), 'bad-signature');
  });

  test('malformed tokens and wrong prefixes fail cleanly', async () => {
    await expectTokenError(openSessionToken('', SECRET, NOW), 'malformed');
    await expectTokenError(openSessionToken('iqs1.abc', SECRET, NOW), 'malformed');
    await expectTokenError(openSessionToken('nope.a.b.c', SECRET, NOW), 'malformed');
    await expectTokenError(openSessionToken('iqs1.!!!.@@@.###', SECRET, NOW), 'malformed');
    const result = await signResultToken({ exp: NOW + 1000 }, SECRET);
    await expectTokenError(openSessionToken(result, SECRET, NOW), 'malformed');
  });

  test('expired state token is rejected with code expired', async () => {
    const token = await sealSessionToken(state, SECRET);
    await expectTokenError(openSessionToken(token, SECRET, NOW + 900_000), 'expired');
    await expect(openSessionToken(token, SECRET, NOW + 899_999)).resolves.toBeDefined();
  });

  test('short master secrets are refused', async () => {
    await expect(sealSessionToken(state, 'too-short')).rejects.toThrow();
  });
});

describe('result token (HMAC-SHA256)', () => {
  const payload = {
    v: 1,
    typ: 'iqaptcha.result',
    jti: 'result-nonce-1',
    iat: NOW,
    exp: NOW + 600_000,
    site_key: 'site_public_key_123',
    iq_score: 121,
    percentile: 91.9,
  };

  test('is readable, signed, and verifiable', async () => {
    const token = await signResultToken(payload, SECRET);
    const parts = token.split('.');
    expect(parts.length).toBe(3);
    expect(parts[0]).toBe('iqr1');
    expect(JSON.parse(Buffer.from(parts[1] as string, 'base64url').toString('utf8'))).toMatchObject({
      iq_score: 121,
      site_key: 'site_public_key_123',
    });
    const opened = await verifyResultToken<typeof payload>(token, SECRET, NOW + 5);
    expect(opened).toEqual(payload);
  });

  test('detects payload tampering, wrong secret, expired tokens and wrong token type', async () => {
    const token = await signResultToken(payload, SECRET);
    const [prefix, body, mac] = token.split('.') as [string, string, string];

    const forgedBody = Buffer.from(JSON.stringify({ ...payload, iq_score: 160 })).toString('base64url');
    await expectTokenError(verifyResultToken(`${prefix}.${forgedBody}.${mac}`, SECRET, NOW), 'bad-signature');

    await expectTokenError(verifyResultToken(token, OTHER_SECRET, NOW), 'bad-signature');
    await expectTokenError(verifyResultToken(`${token}x`, SECRET, NOW), 'bad-signature');
    await expectTokenError(verifyResultToken(`${prefix}.${body}`, SECRET, NOW), 'malformed');
    await expectTokenError(verifyResultToken(token, SECRET, NOW + 600_000), 'expired');

    const session = await sealSessionToken({ exp: NOW + 600_000 }, SECRET);
    await expectTokenError(verifyResultToken(session, SECRET, NOW), 'malformed');
  });
});

describe('MemoryReplayStore', () => {
  test('first consume succeeds, duplicates fail, expiry frees the key', () => {
    let now = 1000;
    const store = new MemoryReplayStore({ now: () => now });
    expect(store.consume('a', 2000)).toBe(true);
    expect(store.consume('a', 2000)).toBe(false);
    expect(store.consume('b', 2000)).toBe(true);
    expect(store.size).toBe(2);
    now = 2001;
    expect(store.consume('a', 5000)).toBe(true);
    expect(store.consume('a', 5000)).toBe(false);
  });

  test('caps memory use under many distinct keys', () => {
    let now = 1000;
    const store = new MemoryReplayStore({ now: () => now, maxEntries: 100 });
    for (let i = 0; i < 500; i++) {
      expect(store.consume(`k${i}`, now + 10_000)).toBe(true);
    }
    expect(store.size).toBeLessThanOrEqual(101);
  });
});
