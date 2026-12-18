import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, gzipSync } from 'node:zlib';

const BUNDLE_PATH = fileURLToPath(new URL('../dist/iqaptcha.js', import.meta.url));
const GZIP_BUDGET = 20 * 1024;

function readBundle(): Buffer {
  if (!existsSync(BUNDLE_PATH)) {
    throw new Error('Widget bundle missing. Run `bun run --cwd packages/widget build` (or root `bun test`) first.');
  }
  return readFileSync(BUNDLE_PATH);
}

describe('built widget bundle', () => {
  test('is under the 20 KB gzip budget with a minified output', () => {
    const code = readBundle();
    const gzip = gzipSync(code, { level: 9 });
    const brotli = brotliCompressSync(code);

    expect(gzip.length).toBeLessThan(GZIP_BUDGET);
    expect(gzip.length).toBeGreaterThan(6 * 1024); // sanity: not an empty/stub bundle
    expect(brotli.length).toBeLessThan(gzip.length);
    expect(code.length).toBeGreaterThan(20 * 1024);
    expect(code.length).toBeLessThan(70 * 1024);
  });

  test('is a self-contained browser IIFE with no external imports, source maps or backend calls', () => {
    const code = readBundle().toString('utf8');
    expect(code.startsWith('/*! IQaptcha widget v0.1.0')).toBe(true);
    expect(code).not.toContain('sourceMappingURL');
    expect(code).not.toMatch(/\bimport\s+[\w{*"']/);
    expect(code).not.toMatch(/\bexport\s+(default|const|class|function|\{)/);
    expect(code).not.toContain('siteverify'); // verification is backend-only; the widget never holds a site secret
    expect(code).not.toContain('require(');
  });

  test('contains the runtime features promised to hosts', () => {
    const code = readBundle().toString('utf8');
    for (const token of [
      'iq-captcha',
      'iqaptcha:start',
      'iqaptcha:warning',
      'iqaptcha:success',
      'iqaptcha:fail',
      'iqaptcha:error',
      'iqaptcha:reset',
      '/api/v1/session/start',
      '/api/v1/session/next',
      'visibilitychange',
      'blur',
      'pointerdown',
      'requestAnimationFrame',
      'attachShadow',
      'formAssociated',
      'setFormValue',
      'Memorize',
    ]) {
      expect(code, `bundle should contain ${token}`).toContain(token);
    }
  });
});
