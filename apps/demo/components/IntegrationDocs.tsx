import { CodeBlock } from './CodeBlock';
import { IconArrowRight, IconLock, IconShield } from './icons';

const API_URL = (process.env.NEXT_PUBLIC_IQAPTCHA_API_URL ?? 'http://localhost:8787').replace(/\/+$/, '');

const WIDGET_SNIPPET = `<!-- 1 · Drop the widget on any page -->
<script src="${API_URL}/widget.js" defer></script>
<iq-captcha
  site-key="YOUR_SITE_KEY"
  api-base="${API_URL}"
></iq-captcha>

<script>
  const widget = document.querySelector('iq-captcha');
  widget.addEventListener('iqaptcha:success', async (event) => {
    const { token } = event.detail;        // signed, single-use
    await fetch('/api/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    });
  });
</script>`;

const VERIFY_SNIPPET = `// 2 · app/api/verify/route.ts — your server, your secret
export async function POST(request: Request) {
  const { token } = await request.json();

  const res = await fetch('${API_URL}/api/v1/siteverify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      secret: process.env.IQAPTCHA_SITE_SECRET,  // never in a browser
      response: token,
    }),
  });

  const v = await res.json();
  if (!v.success) return Response.json({ error: 'invalid' }, { status: 401 });
  if (!v.passed_threshold) return Response.json({ error: 'below_gate' }, { status: 403 });
  return Response.json({ ok: true, iq: v.iq_score, profile: v.subscores });
}`;

const RESPONSE_SNIPPET = `// 3 · What siteverify returns (token is single-use)
{
  "success": true,
  "passed_threshold": true,
  "iq_score": 121,
  "percentile": 91.9,
  "confidence_interval": {
    "level": 0.95, "lower": 106, "upper": 136,
    "margin": 15, "sem": 7.6
  },
  "subscores": {
    "fluid_reasoning": 124,
    "spatial_processing": 119,
    "working_memory": 112,
    "processing_speed": 128
  },
  "integrity": "passed",
  "integrity_flags": [],
  "min_iq": 110,
  "error_codes": []
}`;

const WIDGET_ROWS: Array<[string, string]> = [
  ['site-key', 'Public site key from your registry. Required.'],
  ['api-base', 'API origin. Defaults to the origin that served widget.js.'],
  ['theme', 'light · dark · auto. Styles the trigger card, not the exam sheet.'],
  ['name', 'Form field name when the widget sits inside a <form>.'],
  ['iqaptcha:success', 'event.detail = { token, result }. Token is set as the form value.'],
  ['iqaptcha:fail', 'event.detail = { token, result } after an integrity invalidation.'],
  ['iqaptcha:warning', 'First focus loss: { type: "left_test", count: 1 }.'],
  ['iqaptcha:error', 'Network/API problem: { code, message }.'],
];

const ENDPOINT_ROWS: Array<{ method: string; path: string; note: string }> = [
  { method: 'POST', path: '/api/v1/session/start', note: 'Issues an opaque adaptive session and the first puzzle.' },
  { method: 'POST', path: '/api/v1/session/next', note: 'Grades in server time, updates θ via 2PL IRT, returns the next item or a signed token.' },
  { method: 'POST', path: '/api/v1/siteverify', note: 'Backend-only. { secret, response } → IQ, percentile, CI, subscores, flags.' },
  { method: 'GET', path: '/widget.js', note: 'The <iq-captcha> bundle, under 20 KB gzipped.' },
];

const ENV_ROWS: Array<[string, string]> = [
  ['IQAPTCHA_SECRET', 'Master key (≥ 16 chars). Shared by every API instance; decrypts sessions, signs tokens.'],
  ['IQAPTCHA_SITES', 'JSON registry: [{ siteKey, secretKey, name, minIq }]. Unset = four public demo sites.'],
  ['IQAPTCHA_ALLOWED_ORIGINS', 'Comma-separated browser origins allowed to call /api/*. Default *.'],
  ['NEXT_PUBLIC_IQAPTCHA_API_URL', 'Origin the playground loads widget.js from (default http://localhost:8787).'],
];

function MethodChip({ method }: { method: string }) {
  return (
    <span
      className={`num-mono inline-flex w-[46px] justify-center rounded-md px-1.5 py-1 text-[9px] font-semibold uppercase tracking-[0.08em] ${
        method === 'POST' ? 'bg-accent/12 text-[#A8401F]' : 'bg-teal/10 text-teal'
      }`}
    >
      {method}
    </span>
  );
}

/**
 * Copy-paste integration guide: widget embed, backend verification and the siteverify payload,
 * followed by a compact attribute / endpoint / environment reference.
 */
export function IntegrationDocs() {
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ink/10 bg-cream/70 px-4 py-3 text-[12.5px] text-ink/55">
        <span className="inline-flex items-center gap-2">
          <IconSparkle />
          Run the whole thing locally: <code className="num-mono rounded-md bg-ink/[.06] px-1.5 py-0.5 text-[11px] text-ink/75">bun install</code>
          <IconArrowRight className="h-3.5 w-3.5 text-ink/30" />
          <code className="num-mono rounded-md bg-ink/[.06] px-1.5 py-0.5 text-[11px] text-ink/75">bun run dev</code>
        </span>
        <span className="num-mono text-[10.5px] text-ink/40">API :8787 · playground :3000</span>
      </div>

      <div className="mt-5 grid items-stretch gap-4 lg:grid-cols-3">
        <CodeBlock title="01 · Embed the widget" code={WIDGET_SNIPPET} />
        <CodeBlock title="02 · Verify server-side" code={VERIFY_SNIPPET} />
        <CodeBlock title="03 · Read the verified result" code={RESPONSE_SNIPPET} />
      </div>

      <div className="mt-5 grid items-start gap-5 lg:grid-cols-[1.04fr_0.96fr]">
        <div className="rounded-[26px] border border-ink/10 bg-cream p-5 sm:p-7">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-display text-[24px] font-medium tracking-[-0.02em] text-ink">Widget reference</h3>
            <span className="inline-flex items-center gap-1.5 font-mono text-[9.5px] uppercase tracking-[0.12em] text-ink/35">
              <IconLock className="h-3.5 w-3.5" />
              shadow DOM
            </span>
          </div>
          <dl className="mt-4 divide-y divide-ink/10">
            {WIDGET_ROWS.map(([term, description]) => (
              <div key={term} className="grid grid-cols-[122px_1fr] gap-3 py-2.5 sm:grid-cols-[152px_1fr]">
                <dt className="break-words font-mono text-[11px] font-medium text-ink/75">{term}</dt>
                <dd className="text-[12.5px] leading-relaxed text-ink/55">{description}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-teal/20 bg-teal/[.055] p-3.5 text-[12px] leading-relaxed text-ink/60">
            <IconShield className="mt-0.5 h-4 w-4 flex-none text-teal" />
            <span>
              The widget holds no answer keys and no site secret. Correct answers exist only inside the encrypted session token; scoring happens on
              the API server.
            </span>
          </div>
        </div>

        <div className="rounded-[26px] border border-ink/10 bg-cream p-5 sm:p-7">
          <h3 className="font-display text-[24px] font-medium tracking-[-0.02em] text-ink">API &amp; environment</h3>
          <ul className="mt-4 divide-y divide-ink/10">
            {ENDPOINT_ROWS.map((endpoint) => (
              <li key={endpoint.path} className="py-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <MethodChip method={endpoint.method} />
                  <code className="font-mono text-[11px] font-medium text-ink/80">{endpoint.path}</code>
                </div>
                <p className="mt-1 text-[12.5px] leading-relaxed text-ink/55">{endpoint.note}</p>
              </li>
            ))}
          </ul>

          <h4 className="mt-5 font-mono text-[9.5px] font-semibold uppercase tracking-[0.15em] text-ink/40">Environment</h4>
          <dl className="mt-2 divide-y divide-ink/10">
            {ENV_ROWS.map(([term, description]) => (
              <div key={term} className="py-2.5">
                <dt className="font-mono text-[11px] font-medium text-ink/75">{term}</dt>
                <dd className="mt-0.5 text-[12.5px] leading-relaxed text-ink/55">{description}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-[11.5px] leading-relaxed text-ink/40">
            Full psychometrics, integrity rules and limitations live in <span className="font-mono text-[11px]">PSYCHOMETRICS.md</span>; setup and
            deployment notes are in <span className="font-mono text-[11px]">README.md</span>.
          </p>
        </div>
      </div>
    </div>
  );
}

function IconSparkle() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 flex-none text-accent" fill="none" aria-hidden="true">
      <path d="M12 3.5l1.9 5.2 5.2 1.9-5.2 1.9L12 17.7l-1.9-5.2-5.2-1.9 5.2-1.9L12 3.5z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  );
}
