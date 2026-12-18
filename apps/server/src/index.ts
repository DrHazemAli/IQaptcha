import { createApp, SERVICE_VERSION } from './app';
import { loadSiteConfigs, resolveMasterSecret } from './sites';

const port = Number(process.env.PORT ?? process.env.IQAPTCHA_PORT ?? 8787);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error(`Invalid port: ${process.env.PORT ?? process.env.IQAPTCHA_PORT}`);
}

const { secret, isDevDefault } = resolveMasterSecret(process.env);
const sites = loadSiteConfigs(process.env);
const allowedOriginsRaw = process.env.IQAPTCHA_ALLOWED_ORIGINS?.trim();
const allowedOrigins = !allowedOriginsRaw || allowedOriginsRaw === '*'
  ? '*'
  : allowedOriginsRaw.split(',').map((s) => s.trim()).filter(Boolean);

const app = createApp({
  secret,
  sites,
  allowedOrigins,
  widgetPath: process.env.IQAPTCHA_WIDGET_PATH,
});

const server = Bun.serve({
  port,
  hostname: process.env.HOST ?? '0.0.0.0',
  fetch: app.fetch,
});

console.log(`IQaptcha API v${SERVICE_VERSION} listening on http://localhost:${server.port}`);
console.log(`  Sites (${sites.length}): ${sites.map((s) => `${s.siteKey} [IQ ${s.minIq}+]`).join(', ')}`);
console.log(`  Widget bundle: ${process.env.IQAPTCHA_WIDGET_PATH ?? 'packages/widget/dist/iqaptcha.js'} (GET /widget.js)`);
if (isDevDefault) {
  console.warn('  ⚠ Using the built-in development secret. Set IQAPTCHA_SECRET before exposing this server.');
}
