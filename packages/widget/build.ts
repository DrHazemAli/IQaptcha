import { readFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, gzipSync } from 'node:zlib';
import { build } from 'bun';

const entry = fileURLToPath(new URL('./src/index.ts', import.meta.url));
const outdir = fileURLToPath(new URL('./dist', import.meta.url));
const outfile = `${outdir}/iqaptcha.js`;
const GZIP_BUDGET_BYTES = 20 * 1024; // "<20 KB gzipped"

mkdirSync(outdir, { recursive: true });

const result = await build({
  entrypoints: [entry],
  outdir,
  naming: 'iqaptcha.js',
  format: 'iife',
  target: 'browser',
  minify: true,
  sourcemap: 'none',
  banner: '/*! IQaptcha widget v0.1.0 | MIT License | open-source cognitive verification */',
});

if (!result.success) {
  for (const log of result.logs) console.error(log);
  process.exit(1);
}

const bytes = readFileSync(outfile);
const gzip = gzipSync(bytes, { level: 9 });
const brotli = brotliCompressSync(bytes);

const kb = (n: number): string => `${(n / 1024).toFixed(2)} KB`;
console.log(`\n  IQaptcha widget bundle`);
console.log(`  ─────────────────────────────────────────────`);
console.log(`  dist/iqaptcha.js   ${kb(bytes.length)} minified`);
console.log(`  gzip               ${kb(gzip.length)}   (budget: < ${kb(GZIP_BUDGET_BYTES)})`);
console.log(`  brotli             ${kb(brotli.length)}`);
console.log(`  ─────────────────────────────────────────────\n`);

if (gzip.length >= GZIP_BUDGET_BYTES) {
  console.error(`Widget bundle is ${kb(gzip.length)} gzipped, which exceeds the 20 KB budget.`);
  process.exit(1);
}
