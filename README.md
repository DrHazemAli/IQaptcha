<p align="center">
  <img src="docs/brand/mark.png" width="84" height="84" alt="IQaptcha logo" />
</p>

<h1 align="center">IQaptcha</h1>

<p align="center"><strong>Prove you're human. Show how sharp you are.</strong></p>

<p align="center">
  Open-source, self-hostable cognitive verification — a reCAPTCHA-shaped widget that measures fluid reasoning<br />
  with short, adaptive, freshly generated puzzles and hands your backend a signed IQ estimate.
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-177E79?style=flat-square" alt="License: MIT" /></a>
  <a href="https://bun.sh"><img src="https://img.shields.io/badge/runtime-Bun%201.4-171A1F?style=flat-square&amp;logo=bun&amp;logoColor=F6F0E4" alt="Runtime: Bun 1.4" /></a>
  <a href="#testing-and-validation"><img src="https://img.shields.io/badge/tests-100%20passing-177E79?style=flat-square" alt="100 tests passing" /></a>
  <a href="#embed-the-widget"><img src="https://img.shields.io/badge/widget-13.2%20KB%20gzip%20%C2%B7%20budget%20%3C%2020%20KB-E4572E?style=flat-square" alt="Widget: 13.2 KB gzipped, under a 20 KB budget" /></a>
  <a href="#contributing"><img src="https://img.shields.io/badge/PRs-welcome-E4572E?style=flat-square" alt="PRs welcome" /></a>
</p>

<p align="center">
  <a href="#quick-start"><strong>Quick start</strong></a> &nbsp;·&nbsp;
  <a href="#how-it-works"><strong>How it works</strong></a> &nbsp;·&nbsp;
  <a href="#embed-the-widget"><strong>Embed</strong></a> &nbsp;·&nbsp;
  <a href="#api-reference"><strong>API</strong></a> &nbsp;·&nbsp;
  <a href="#configuration"><strong>Configuration</strong></a> &nbsp;·&nbsp;
  <a href="PSYCHOMETRICS.md"><strong>Psychometrics</strong></a>
</p>

<br />

<p align="center">
  <img src="docs/brand/featured.png" alt="IQaptcha landing page: 'Prove you're human. Show how sharp you are.' beside a certificate-style score slip showing IQ 121, a verified stamp and a real generated matrix item" width="100%" />
</p>
<p align="center"><sub>The playground in <code>apps/demo</code>: a real widget, real generated puzzles, and a room that opens only after the server verifies the token.</sub></p>

> **The idea.** reCAPTCHA asks *"are you human?"* IQaptcha asks *"how sharp are you?"* It replaces the checkbox with a 45–90 second adaptive reasoning test, scores it with a **two-parameter logistic IRT model**, and returns `iq_score`, `percentile`, a confidence interval, indicative subscores and a single-use signed token. Gate any page or community by a minimum IQ — or simply read the score.

---
<h3 align="center"> Why IQaptcha? </h3>


| | |
|---|---|
| **Feels like reCAPTCHA. Asks for more.** | One click opens a calm, distraction-free test sheet instead of a grid of traffic lights. No account, no fixed question bank, nothing to cram the night before. |
| **Nothing to study. Nothing to scrape.** | Every puzzle is written fresh at request time by four procedural engines: matrices, 2D and 3D rotation, sequences and flash-and-transform memory. There is no fixed bank to memorize or leak, and each puzzle renders as paths-only SVG, so a DOM scraper finds no text or semantics to read. |
| **Meets you at your edge, then lets you go.** | Everyone starts at IQ 100. A fast correct answer can lift the next item two tiers or more; a miss steps down. The test ends as soon as the estimate is tight enough, with a hard cap so nobody is stuck at the screen. |
| **A score that shows its error bars.** | IQ estimate, percentile, 95% interval and SEM on the standard normal scale, plus indicative subscores. Across 4,000 simulated cases: mean 100.2, SD 16.0, r = 0.883, 96.3% interval coverage. |
| **Notices when someone stops paying attention.** | The server times every answer, enforces strict budgets, flags tab switches, window blur and synthetic input, keeps session state encrypted, and issues single-use tokens. Casual cheating gets expensive. |
| **Tiny on the page. Yours to host.** | The whole widget is 13.2 KB gzipped (budget under 20 KB) with zero dependencies, no tracking and no outside calls. The API is Hono on Bun; the playground is Next.js 16. |

---

## A personal note from Hazem

I'll be honest about why this repo exists. It's personal.

I watch people hand over the little acts of thinking, one by one. Someone writes an article, a post, a comment under a video, anything at all. Someone else asks an AI to write the response. Then another AI answers that, and in the worse cases a workflow runs the whole loop by itself: one model publishes, another responds, over and over, with nobody in the room. It's an AI talking to an AI while a real person sits in the middle, nodding along. More of us are losing the muscle for it. The patience to actually think. To research. To sit with a hard question for five minutes without reaching for the nearest chatbot.

We laughed at *Idiocracy*. I don't laugh as much now. It feels less like satire every year.

There is an Arabic quote I keep coming back to:

> كلما زادت نسبة غباء الفرد زادت رغبته في التكاثر، وأفضل الأفراد من لا يتجاوزون في نسلهم الطفل الواحد، أما الأفضل -مثلك- فيتوصلون إلى الاستنتاج بأنهم لن ينجبوا على الإطلاق، وتلك هي النكبة.
>
> Translation: "The more the individual's ignorance grows, the more their desire to reproduce grows. The best of individuals are those who have no more than one child in their offspring. As for the very best, like you, they reach the conclusion that they will never have children at all. And that is the catastrophe."

A CAPTCHA won't fix that. I know it won't. But I refuse to build another tool that makes thinking optional. So this repo fights back the only way I know how with code: it protects quality content, and the rooms around it, from the race to the bottom by asking one very small thing at the door. Sit with a puzzle for a minute. Look at it. Turn it around. Don't ask the model. Just think.

That's the whole reason. Thanks for being here.

*Hazem*

---

## A look inside


<p align="center">
  <img src="docs/screenshots/hero.jpg" alt="IQaptcha landing page: 'Prove you're human. Show how sharp you are.' beside a certificate-style score slip showing IQ 121, a verified stamp and a real generated matrix item" width="100%" />
</p>


| Unlocked IQ-gated club | Cognitive profile |
|:---:|:---:|
| [<img src="docs/screenshots/playground.jpg" alt="The 110 Club unlocked after server-side verification, with the widget trigger showing Verified IQ 121 and the siteverify pipeline complete" />](docs/screenshots/playground.jpg) | [<img src="docs/screenshots/profile.jpg" alt="Cognitive profile card: IQ 121, Superior range, 92nd percentile, 95% interval 106–136, bell curve and four indicative subscores" />](docs/screenshots/profile.jpg) |
| **The door does not move until `siteverify` says so.** The browser can show a result; the room still stays locked until your backend gets `passed_threshold: true` back. The three-step trace shows the token arrive, the server answer, and the gate open in that order. | **A score with its working shown.** Instead of a bare 121, the card puts it on the population curve beside "92nd percentile, 95% CI 106–136", then splits the reasoning into four bars. Every figure comes from the verified `siteverify` payload, not from browser paint. |

| The widget at work | On a phone |
|:---:|:---:|
| [<img src="docs/screenshots/widget.jpg" alt="The IQaptcha result sheet over a blurred page: IQ 121, badge showing the 110+ threshold cleared, subscores and a Continue button" />](docs/screenshots/widget.jpg) | [<img src="docs/screenshots/mobile.jpg" alt="Three phone-width views: the landing hero, the unlocked club room and the cognitive profile" />](docs/screenshots/mobile.jpg) |
| **One puzzle at a time, then the whole picture.** The sheet shows a single puzzle, one countdown bar and four answers. The last answer turns it into IQ 121, the bell curve, the 95% interval and the gate verdict; Continue folds it into a "Verified · IQ 121" badge. | **Sized for the 360 px phone already in their pocket.** Under 520 px the four answers become two rows of 98 px-tall tiles, the puzzle canvas tightens to 224 px so it never needs sideways scrolling, and anything taller scrolls inside the sheet instead of the page behind it. No app, no "rotate your phone", no "continue on a desktop". |

---

## Quick start

**Prerequisites:** [Bun](https://bun.sh) ≥ 1.2 (developed and tested on Bun 1.4) and Node.js ≥ 20.9 for the Next.js playground.

```bash
git clone https://github.com/DrHazemAli/IQaptcha.git
cd IQaptcha
bun install
bun run dev
```

That is the whole setup for local use. `bun run dev` builds the widget bundle, then starts:

| Service | URL | Notes |
|---|---|---|
| Playground | <http://localhost:3000> | Next.js 16 app with the live club, profile visualizer and docs |
| API server | <http://localhost:8787> | Hono on Bun; session, adaptive loop, `siteverify`, health |
| Widget bundle | <http://localhost:8787/widget.js> | Served by the API server with CORS and caching headers |

No env file is needed locally: the API boots with a development secret and four public demo sites (`iqaptcha_demo_100` … `iqaptcha_demo_130`). **Set real secrets and your own site registry before exposing it anywhere** — see [Configuration](#configuration).

### Scripts

| Command | What it does |
|---|---|
| `bun run dev` | Build the widget, then run API (`:8787`) and playground (`:3000`) together |
| `bun run dev:server` / `bun run dev:demo` | Run one side only (with watch / HMR) |
| `bun run build` | Production build of the widget bundle and the Next.js playground |
| `bun run test` | Build the widget, then run every `bun test` suite |
| `bun run typecheck` | Strict TypeScript checks for all four packages |
| `bun run verify` | `typecheck` + `test` — the gate to run before every push |
| `bun run start:server` | Build the widget and start the API in the foreground |

---

## How it works

```mermaid
sequenceDiagram
    autonumber
    participant W as IQaptcha widget
    participant A as IQaptcha API (Bun + Hono)
    participant H as Your backend
    W->>A: POST /api/v1/session/start { site_key }
    A-->>W: sealed session + first item (no answer key)
    loop adaptive items until the estimate is tight
        W->>A: POST /api/v1/session/next { answer, telemetry }
        Note over A: grade in server time · 2PL/EAP update · select next tier + family
        A-->>W: next item … or finished
    end
    A-->>W: signed result token (iqr1…) + display result
    W-->>H: iqaptcha:success { token }
    H->>A: POST /api/v1/siteverify { secret, response }
    A-->>H: { success, passed_threshold, iq_score, percentile, … }
    H-->>H: unlock only if success && passed_threshold
```

Three invariants make the score trustworthy:

1. **Answers never reach the browser.** Each puzzle response carries only the rendered SVGs, instruction, tier and budget. The key, 2PL parameters and session state live inside an AES-256-GCM + HMAC-SHA256 sealed token the client cannot read or forge.
2. **Scoring uses server time only.** `response_time_ms` from the widget is diagnostic; grading, timeouts and rapid-response checks all use the interval between issuing an item and receiving the next request.
3. **The gate lives on your server.** `passed_threshold` is `success && iq_score >= site.minIq` for the site that owns the secret used in `siteverify`. The browser cannot relax it, and result tokens are single-use.

---

## What it measures

IQaptcha samples a narrow, non-verbal slice of the Cattell–Horn–Carroll (CHC) model. Nothing scored depends on vocabulary, arithmetic, cultural knowledge or memorised trivia.

| Ability | Code | How IQaptcha samples it |
|---|---|---|
| Fluid reasoning | $G_f$ | Rule discovery in progressive matrices and multi-attribute sequences |
| Visual-spatial processing | $G_v$ | Mental rotation of asymmetric polygons and 3D-projected cubes; grid transforms after a flash |
| Visual working memory | $G_{wm}$ | Flash-and-transform: hold a lit grid briefly, then identify its transformed state |
| Processing speed | $G_s$ | Accuracy weighted against strict server-enforced item budgets (indicative only) |

**The model.** Every item is calibrated with discrimination `a` and difficulty `b`; the probability of a correct answer is

```text
P(correct | θ) = 1 / (1 + e^(−a(θ − b)))          2PL
```

After each response, the ability estimate is the **expected a posteriori** mean over a 201-point grid on `[−5, 5]` with a weakly informative prior `N(0, 1.8²)`. The reported score is `round(100 + 15·θ̂)` (reporting rails 55–165), percentile `= 100·Φ(θ̂)`, and a 95% interval of `θ̂ ± 1.96·SD_posterior` on the IQ scale — typically **±13 to ±18 points**, reported honestly rather than trimmed.

**Difficulty tiers.** Ten tiers span IQ 75 to 155, denser near the population mean; actual item difficulty adds a seeded ±0.08-logit jitter.

| Tier | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
|---|---|---|---|---|---|---|---|---|---|---|
| Target IQ | 75 | 85 | 95 | 100 | 105 | 115 | 125 | 135 | 145 | 155 |
| Difficulty `b` | −1.67 | −1.00 | −0.33 | 0.00 | 0.33 | 1.00 | 1.67 | 2.33 | 3.00 | 3.67 |

**Adaptive loop.** Each test is short and adaptive. The opening item starts at tier 4 (`b = 0`, IQ 100), and the opening items come from different puzzle families in a seeded order.

- **Next target:** after a correct answer, `θ̂ + 0.85` (or `θ̂ + 1.10` if the answer came in ≤ 50% of the budget); after a miss or timeout, `θ̂ − 0.55`. The next tier is the nearest calibrated tier.
- **Stopping:** the engine stops early once the posterior SD reaches its checkpoint threshold; otherwise it continues to the hard item cap. Upcoming items go to whichever family has been used least.
- **Subscores:** `fluid_reasoning`, `spatial_processing` and `working_memory` are loading-weighted EAP estimates; `processing_speed` combines accuracy with the fraction of each item budget used. They are indicative: each draws on only a small slice of the test and shrinks toward the mean.

**Monte Carlo validation** (4,000 simulated examinees, true θ ~ N(0, 1) truncated to [−3, 3], responses sampled from the same 2PL model; asserted in `packages/core/test/adaptive.test.ts`):

| Metric | Result |
|---|---|
| Mean estimated IQ | 100.2 |
| SD of estimated IQ (true sample SD 15.0) | 16.0 |
| Correlation with true ability | 0.883 |
| Mean posterior SEM | 7.8 IQ points |
| Empirical coverage of the 95% interval | 96.3% |
| Mean estimate, true θ ≥ 1.5 (true mean IQ 128.8) | 126.1 |
| Mean estimate, true θ ≤ −1.5 (true mean IQ 71.3) | 72.6 |

The full psychometric specification — item construction, distractor design, equations, integrity rules, validation methodology, ethics and references — lives in **[PSYCHOMETRICS.md](./PSYCHOMETRICS.md)**.

---

## The four puzzle engines

**There is no fixed puzzle bank.** Every item is generated at request time from a fresh 32-bit seed, so puzzles never run out and nothing can be memorized ahead of time. Each item has one key and three plausible distractors; option order is shuffled. SVGs contain only `<svg>`, `<path>` and `<g>` — no text, ids, classes, data attributes or images — with sub-pixel geometric jitter.

| # | Engine | What you do | How difficulty scales across tiers 1 → 10 |
|---|---|---|---|
| 01 | **Progressive matrices** | Pick the tile that completes a 3×3 matrix | Rotation → element count → rotation + count → checkerboard fill → two-axis rotation → reflection parity → boolean **XOR** overlays over 4, 6, 8 and 9 features |
| 02 | **Mental rotation** | Pick the same figure rotated — never mirrored | Jittered 5–8 vertex polygons with tighter angle clusters and subtler vertex changes → 3D-projected cubes where exactly one option is a cyclic face permutation and the rest are reflections |
| 03 | **Sequence induction** | Pick the figure that comes next | 2–4 simultaneous rules: sides +1, rotation steps from 90° down to 30°, dot count +1 or parity, fill alternation; starting values and phases random |
| 04 | **Flash & transform** | Memorise a briefly flashed grid, then pick its transformed state | 3×3 → 4×4 → 5×5 grids, 3–9 lit cells, flash shrinking 1.70 s → 1.25 s; rotate 90°/180°, flip, transpose; options exist only after the flash |

Per-item time budgets are strict and enforced by the server: matrices 24 → 15 s, rotation and series 20 → 13.7 s, memory 14.7 → 9.75 s (including the flash). A timeout is graded incorrect and flagged; the 1.2 s grace window absorbs network latency.

---

## Embed the widget

### 1. Drop in the script and element

```html
<script src="https://iqaptcha.your-domain.com/widget.js" defer></script>

<iq-captcha
  site-key="YOUR_SITE_KEY"
  api-base="https://iqaptcha.your-domain.com"
></iq-captcha>
```

For local development use `http://localhost:8787` for both URLs. If `api-base` is omitted, the widget uses the origin that served `widget.js` (falling back to `http://localhost:8787`), so serving the bundle from your API origin lets you write just `<iq-captcha site-key="…">`.

### 2. Attributes

| Attribute | Required | Description |
|---|---|---|
| `site-key` | yes | Public site key from your registry. Safe to expose. |
| `api-base` | no | API origin the widget calls. Defaults to the script origin. |
| `theme` | no | `light` (default), `dark` or `auto` — styles the trigger card; the exam sheet stays warm paper so puzzle contrast is consistent. |
| `name` | no | Form field name. Inside a `<form>`, the signed token is submitted under this name via `ElementInternals.setFormValue` and cleared on reset. |

### 3. Listen for the token

```js
const widget = document.querySelector('iq-captcha');

widget.addEventListener('iqaptcha:success', async (event) => {
  const { token } = event.detail; // signed, single-use result token
  await fetch('/api/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  });
});
```

All events bubble and cross the shadow boundary (`composed: true`).

| Event | `event.detail` | When it fires |
|---|---|---|
| `iqaptcha:start` | `{ siteKey, sessionId }` | A session exists and the first item is about to render |
| `iqaptcha:warning` | `{ type: 'left_test', count }` | The user left the test (window blur or hidden tab); first leave warns |
| `iqaptcha:success` | `{ token, result }` | A valid score is complete. `result.passed_threshold` may be `false` — always verify server-side |
| `iqaptcha:fail` | `{ token, result }` | The attempt was invalidated; `result.iq_score` is `null` and the token is rejected by `siteverify` |
| `iqaptcha:error` | `{ code, message }` | Network, API or configuration error; the sheet offers a retry where possible |
| `iqaptcha:reset` | `{}` | The widget returned to idle (closed mid-test, retried, or `reset()` called) |

### 4. JavaScript API

```js
widget.getResponse();   // signed token while a completed result is present, otherwise null
widget.responseToken;   // alias of getResponse()
widget.reset();         // back to idle; clears token, badge and form value
widget.open();          // same as clicking the trigger
```

### Behaviour worth knowing

- **Form integration.** Place `<iq-captcha name="iqaptcha-response" site-key="…">` inside a `<form>`; on completion the token becomes the field value. If the user starts a retake, the old value is cleared.
- **Timers and focus.** Each item shows a live countdown bar and auto-submits a timeout at zero. Leaving the tab or blurring the window during an active test shows a warning toast and records a soft flag. A second distinct leave (deduplicated within 700 ms) aborts the test immediately; `siteverify` then reports `success: false` with `integrity: "failed"`.
- **Memory items withhold options.** During the flash, option buttons are not present in the DOM at all; they are created only when the flash ends.
- **Accessibility.** Options are real buttons, number keys 1–4 select answers, focus moves to the result action after completion, and a live region announces state changes. Puzzles are visual by nature — provide an alternative route or manual review if you gate essential services.
- **No dependencies, no tracking.** The bundle is self-contained, renders in Shadow DOM, and makes network calls only to `api-base` (`/session/start`, `/session/next`). It never sees a site secret or an answer key.

---

## API reference

Base URL: your API origin (default `http://localhost:8787`). All bodies are JSON unless noted. Errors use a non-2xx status with `{ "error": "code", "message": "…" }`; `siteverify` always answers HTTP 200 with `error_codes`.

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/api/v1/session/start` | Create a sealed adaptive session and return the first puzzle |
| `POST` | `/api/v1/session/next` | Grade the active item in server time, update θ, return the next puzzle or finish |
| `POST` | `/api/v1/siteverify` | Backend-only: validate a result token and read the score (JSON or form-encoded) |
| `GET` | `/widget.js` | The built `<iq-captcha>` bundle |
| `GET` | `/health` | `{ ok: true, service: "iqaptcha", version }` |

### `POST /api/v1/session/start`

```json
{ "site_key": "iqaptcha_demo_110" }
```

```json
{
  "session_id": "ses_4f1c…",
  "session_token": "iqs1.<iv>.<ciphertext>.<hmac>",
  "site": { "site_key": "iqaptcha_demo_110", "name": "The 110 Club", "min_iq": 110 },
  "config": { "result_ttl_seconds": 600 },
  "item": {
    "id": "itm_1_9b2e…",
    "type": "matrix",
    "tier": 4,
    "number": 1,
    "budget_ms": 21000,
    "instruction": "Which tile completes the pattern?",
    "stem_svg": "<svg viewBox=\"0 0 360 360\" …>…</svg>",
    "options": ["<svg …>", "<svg …>", "<svg …>", "<svg …>"]
  }
}
```

The example is abbreviated: the live payload also carries the engine's item limits in `config` and on `item`. `session_token` is opaque and each state is single-use; if a network response is lost, start a new session. Sessions expire 15 minutes after creation. Unknown keys return `400 { "error": "invalid-site-key" }`.

### `POST /api/v1/session/next`

```json
{
  "session_token": "iqs1.…",
  "item_id": "itm_1_9b2e…",
  "answer_index": 2,
  "response_time_ms": 4120,
  "telemetry": {
    "leave_events": 0,
    "synthetic_events": 0,
    "pointer_events": 48,
    "key_events": 0,
    "touch_events": 0
  }
}
```

`answer_index` is `0..3`, or `null` for a timeout/abort. `telemetry` is optional; its counters are cumulative for the session. `response_time_ms` is stored for diagnostics only.

**Continuing** (`200`): `{ "done": false, "session_token": "iqs1.…", "item": { … }, "progress": { "answered": 1 } }`

**Finished** (`200`):

```json
{
  "done": true,
  "token": "iqr1.<payload>.<hmac>",
  "result": {
    "integrity": "passed",
    "integrity_flags": [],
    "iq_score": 121,
    "percentile": 91.9,
    "confidence_interval": { "level": 0.95, "lower": 106, "upper": 136, "margin": 15, "sem": 7.6 },
    "subscores": { "fluid_reasoning": 124, "spatial_processing": 119, "working_memory": 112, "processing_speed": 128 },
    "min_iq": 110,
    "passed_threshold": true,
    "duration_ms": 41200
  }
}
```

`result` is a convenience for UI. The **token** is the only thing your backend should trust; on integrity invalidation it is still issued, but with `integrity: "failed"`, `null` scores and `passed_threshold: false`, and `siteverify` rejects it.

Errors: `400 invalid-session | invalid-item | invalid-answer`, `409 session-already-used`, `410 session-expired`. A rejected request does not consume the session step, so a mistyped item id or answer index can be corrected.

### `POST /api/v1/siteverify`

reCAPTCHA-style fields `secret` and `response`, as JSON or `application/x-www-form-urlencoded`:

```bash
curl -s http://localhost:8787/api/v1/siteverify \
  -d secret=YOUR_SITE_SECRET \
  -d response=iqr1...
```

```json
{
  "success": true,
  "passed_threshold": true,
  "iq_score": 121,
  "percentile": 91.9,
  "confidence_interval": { "level": 0.95, "lower": 106, "upper": 136, "margin": 15, "sem": 7.6 },
  "subscores": { "fluid_reasoning": 124, "spatial_processing": 119, "working_memory": 112, "processing_speed": 128 },
  "integrity": "passed",
  "integrity_flags": [],
  "min_iq": 110,
  "site_key": "iqaptcha_demo_110",
  "site_name": "The 110 Club",
  "challenge_ts": "2026-12-18T22:16:28.767Z",
  "duration_ms": 41200,
  "error_codes": []
}
```

- **`success`** — token signature valid, unexpired, unused, bound to the site that owns `secret`, and integrity checks passed.
- **`passed_threshold`** — `success && iq_score >= site.minIq`, evaluated against the site's current configured threshold.
- **`integrity_flags`** — even successful results may carry soft notes: `left_test` (one leave), `rapid_response` (one fast answer), `timeout`, `synthetic_input`.
- **`error_codes`** — `missing-input-secret`, `missing-input-response`, `invalid-input-secret`, `invalid-token`, `token-expired`, `token-already-used`, `integrity-failed`. Score fields are `null` when verification fails.

### Backend verification example

```ts
// app/api/verify/route.ts — your server, your secret
const API = process.env.IQAPTCHA_API_URL ?? 'http://localhost:8787';

export async function POST(request: Request) {
  const { token } = await request.json();

  const res = await fetch(`${API}/api/v1/siteverify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      secret: process.env.IQAPTCHA_SITE_SECRET, // never in a browser
      response: token,
    }),
  });
  const v = await res.json();

  if (!v.success) return Response.json({ error: 'invalid' }, { status: 401 });
  if (!v.passed_threshold) return Response.json({ error: 'below_gate', iq: v.iq_score }, { status: 403 });
  return Response.json({ ok: true, iq: v.iq_score, profile: v.subscores });
}
```

The playground's working version is in [`apps/demo/app/api/verify/route.ts`](./apps/demo/app/api/verify/route.ts). Any language or framework that can POST JSON and keep a secret works the same way.

---

## Configuration

### API server (`apps/server`)

| Variable | Default | Description |
|---|---|---|
| `PORT` (or `IQAPTCHA_PORT`) | `8787` | Listen port |
| `HOST` | `0.0.0.0` | Bind address |
| `IQAPTCHA_SECRET` | built-in dev secret | Master key, ≥ 16 characters. HKDF derives the AES-GCM and HMAC keys. **Every API instance must share it**; rotating it invalidates in-flight sessions and outstanding tokens |
| `IQAPTCHA_SITES` | four public demo sites | JSON registry — see below |
| `IQAPTCHA_ALLOWED_ORIGINS` | `*` | Comma-separated browser origins allowed to call `/api/*` |
| `IQAPTCHA_WIDGET_PATH` | `packages/widget/dist/iqaptcha.js` | Path to the widget bundle served at `/widget.js` |

`IQAPTCHA_SITES` is a JSON array of `{ siteKey, secretKey, name, minIq }` (`secretKey` ≥ 8 characters, `minIq` an integer 40–180; keys unique). When unset, the server registers the public demo sites — usable only for local play:

```json
[
  { "siteKey": "club_public_key",   "secretKey": "club_private_secret_long",   "name": "The 110 Club",   "minIq": 110 },
  { "siteKey": "lounge_public_key", "secretKey": "lounge_private_secret_long", "name": "The 130 Lounge", "minIq": 130 }
]
```

### Playground (`apps/demo`)

| Variable | Default | Description |
|---|---|---|
| `NEXT_PUBLIC_IQAPTCHA_API_URL` | `http://localhost:8787` | API origin the browser loads `widget.js` from (inlined at build/start) |
| `IQAPTCHA_API_URL` | falls back to the value above | API origin used server-side by `app/api/verify/route.ts` |
| `IQAPTCHA_SECRET_100` … `IQAPTCHA_SECRET_130` | public demo secrets | Site secrets for the demo keys, kept server-side in the verify route |

To override locally, copy [`.env.example`](./.env.example) to `apps/server/.env` and `apps/demo/.env.local` (each app reads its own directory), or export the variables in your shell. `.env.example` documents every variable.

### Production checklist

- [ ] Set a long random `IQAPTCHA_SECRET` (32+ bytes) and a real `IQAPTCHA_SITES` registry. The built-in secret and demo sites are public knowledge.
- [ ] Terminate TLS in front of the API and set `IQAPTCHA_ALLOWED_ORIGINS` to your real browser origins.
- [ ] Serve `widget.js` from your API or a CDN and set `api-base` explicitly.
- [ ] **Share the replay store across API instances.** The reference `MemoryReplayStore` is per process. Implement the `ReplayStore` interface (`packages/core/src/infrastructure/replay.ts`) on Redis/Valkey/KV so single-use states and tokens cannot be replayed on another instance. Without it, HMAC verification stays stateless but replay protection is per instance.
- [ ] Rate-limit `/session/start`, `/session/next` and `/siteverify` at your edge. If the gate matters, allow **one attempt per account** — retakes improve with practice.
- [ ] Monitor `/health`, rotate secrets on a schedule, and keep raw tokens and secrets out of logs.
- [ ] Treat scores as screening signals. Near the cut score, uncertainty is roughly ±13–18 IQ points; consider surfacing the interval or requiring a margin.

---

## Security and integrity

| Token | Format | Protection | Lifetime | Replay control |
|---|---|---|---|---|
| Session state | `iqs1.<iv>.<ciphertext>.<hmac>` | AES-256-GCM with AAD, wrapped in an explicit HMAC-SHA256 over the ciphertext (encrypt-then-MAC); keys derived with HKDF-SHA256 | 15 minutes | Single-use state nonce consumed on each `/next` |
| Result | `iqr1.<base64url payload>.<hmac>` | Readable but tamper-evident HMAC-SHA256; contains no secrets | 10 minutes | Single-use `jti` consumed by `siteverify` |

**Strike model.** Each distinct leave event, fast answer (under 400 ms, or `flash + 400 ms` for memory items — measured by the server), or reported synthetic input event adds one strike. Two strikes invalidate the attempt immediately: the response is `integrity: "failed"`, no score is recorded for the triggering answer, and `siteverify` rejects the token. Timeouts are graded incorrect and flagged with `timeout` but add no strike. Soft flags survive on successful results so hosts can apply stricter policies.

**Hardening.**

- **No answer leakage:** keys, parameters and seeds exist only inside the sealed session token; option order is shuffled and never exposed in the DOM before a memory flash ends.
- **Hardened SVGs:** paths only, generated from seeded geometry with sub-pixel jitter; three.js/ML parsing of the raw markup as text yields nothing semantic.
- **Tamper and replay:** ciphertext and MAC are checked in constant time; replay nonces cover both session steps and result tokens; wrong-site secrets fail without consuming the token.
- **What client telemetry can and cannot do:** `leave_events` and `synthetic_events` are client-attested secondary signals. Server-side timing, encrypted state and server-held keys are the primary controls. A custom client can lie about blur events; it cannot read answers, forge tokens or speed up the clock. See the threat table in [PSYCHOMETRICS.md §7.1](./PSYCHOMETRICS.md#71-threat-model).

Found a vulnerability? Please open a private security advisory on GitHub rather than a public issue.

---

## Testing and validation

```bash
bun run verify                        # typecheck all packages, build widget, run all tests
bun test packages/core/test           # engine, puzzles, IRT, Monte Carlo, tokens, flows
bun test apps/server/test             # Hono API, CORS, siteverify, end-to-end HTTP
bun test packages/widget/test         # happy-dom behaviour + bundle size budget
```

| Suite | Tests | What it proves |
|---|---|---|
| `packages/core/test` | 70 | 2PL probability, information and log-stability; EAP behaviour; puzzle invariants across every family × 10 tiers × multiple seeds (valid key, four distinct options, hardened path-only SVG, determinism, seed sensitivity, calibration bounds, reflection and cube-permutation logic, memory transforms); **Monte Carlo validation** of the adaptive scorer on 4,000 simulated examinees; sealed/signed token tamper, expiry and type confusion; full engine flows for thresholds, soft flags, invalidation, replay, statelessness and error cases |
| `apps/server/test` | 15 | Config loaders; JSON validation and error mapping; CORS preflight and restricted origins; 64 KB payload cap; `GET /widget.js` delivery and 503 fallback; complete adaptive flow over HTTP; JSON and form-encoded `siteverify`; single-use replay; threshold enforcement; integrity invalidation; expiry |
| `packages/widget/test` | 15 | Real DOM behaviour under happy-dom: mouse and keyboard answers, selection feedback, memory flash withholding options until reveal, timer auto-submit exactly once, blur warning dedupe and second-leave invalidation, retry and quit flows, network/config/API error states, stale-response protection, `api-base` normalisation, events crossing the shadow boundary — plus gzip budget, IIFE hygiene and feature checks on the built bundle |

The playground, widget and API were also exercised together in headless Chrome against a running Next.js dev server: the real widget was loaded from the API server, opened, answered, verified through the Next.js route, and the gate unlocked. `bun run build` passes for both the widget and the Next.js app.

---

## The playground

[`apps/demo`](./apps/demo) is a Next.js 16 + Tailwind CSS v4 single-page showcase and reference integration:

- **Hero** with a live "certificate of cognitive verification" containing a real engine-generated matrix item.
- **IQ-gated club** with selectable thresholds at IQ 100 / 110 / 120 / 130. The widget is mounted imperatively from the API server's `/widget.js`. On `iqaptcha:success` the page posts the token to `/api/verify`, which calls `siteverify` with the server-only secret. Only a verified `passed_threshold: true` unlocks the room and fills the profile. A three-row pipeline shows widget → siteverify → gate state live.
- **Cognitive profile** built exclusively from the verified `siteverify` response: IQ score, percentile band, 95% CI, SEM, a population bell curve with your position and the site gate, indicative subscores and the integrity summary. Empty until verification succeeds.
- **How it works** gallery rendering four real sample items from the puzzle engine at request time.
- **Integration docs** with copy buttons, widget reference, endpoint list and environment summary.

The demo has no database and no hidden bypass: the four demo site keys are public by design and meant for local play. Override secrets and registry in any real deployment.

---

## Honest limitations

> IQaptcha is an open-source, speeded **screening** instrument. It is not a clinical IQ test, not a substitute for a validated battery such as the WAIS, and not a basis for high-stakes decisions.

1. **Narrow construct.** It samples speeded non-verbal fluid and visual reasoning. Verbal, quantitative and knowledge abilities are not measured; a verbally gifted person with weaker visuospatial reasoning will score lower than a full-scale battery would suggest.
2. **Few items, wide intervals.** Each test yields only a handful of binary responses, which carry limited information. The 95% interval is typically ±13–18 IQ points; decisions near a threshold are uncertain. Point-estimate comparisons at the gate are a design choice, not statistical precision.
3. **Speededness.** Time pressure is a deliberate anti-LLM and processing-speed feature, but it can depress careful or reflective thinkers and partially reflects device and network latency despite the grace window.
4. **A priori item parameters.** Difficulty and discrimination are theory-driven calibrations validated by simulation under the 2PL model — not norms from a representative standardisation sample. A public deployment that reports norm-referenced scores should recalibrate on its own data; generated items are not pre-tested for differential item functioning.
5. **Practice and retakes.** Scores improve with familiarity. Rate-limit attempts and enforce one attempt per account on your side if the gate matters.
6. **Integrity signals are deterrents, not proof.** A determined adversary with a custom client or a second device can defeat client telemetry. Server timing, opaque tokens and speeded budgets raise the cost; they do not make cheating impossible.
7. **Accessibility.** The puzzles are visual. Do not lock essential services behind an inaccessible test; offer an alternative path or manual review.

Full detail, including calibration caveats and references, is in [PSYCHOMETRICS.md §9](./PSYCHOMETRICS.md#9-honest-limitations--ethics).

---

## Contributing

Contributions are welcome — bug reports, docs, puzzle variants, accessibility improvements, additional language bindings or careful psychometric work.

1. Open an issue for anything larger than a small fix so the approach can be agreed first.
2. Fork, branch from `main`, make focused commits, and run `bun run verify` before opening a PR.
3. Keep `packages/core` free of framework and runtime dependencies; keep the widget under its 20 KB gzip budget with zero runtime dependencies.
4. Changes to scoring, item selection, calibration or integrity rules must update `PSYCHOMETRICS.md` and the simulation/engine tests alongside the code.
5. New puzzle variants should include invariants tests (valid key, distinct options, hardened SVG, tier mapping) and respect the rule tables in the spec.
6. Be decent in issues and reviews. This project exists to make verification more interesting, not to make people feel small.

Good first issues: an in-memory-free Redis `ReplayStore`, keyboard-accessible alternative for rotation items, a Svelte/React wrapper package, a Hono deploy example for Docker/Fly/Cloudflare, and empirical item-calibration scripts.

---

## Credits

**Created and maintained by [Hazem Ali](https://github.com/DrHazemAli).**

- GitHub: [@DrHazemAli](https://github.com/DrHazemAli)
- Repository: [DrHazemAli/IQaptcha](https://github.com/DrHazemAli/IQaptcha)



The measurement design draws on Cattell–Horn–Carroll theory, Raven's Progressive Matrices, Shepard–Metzler mental rotation and item response theory literature cited in [PSYCHOMETRICS.md](./PSYCHOMETRICS.md#10-selected-references). Thanks to the open-source community whose tools and writing made this possible.

If you build on IQaptcha, keep the credit and the MIT license notice.

---

## License

[MIT](./LICENSE) © 2026 Hazem Ali.

<p align="center"><sub><a href="#iqaptcha">Back to top</a> · If you gate a community with IQaptcha, say clearly that it is a rough, speeded screening estimate — and be kind about it.</sub></p>
