/**
 * Shadow-DOM styles for <iq-captcha>.
 * The trigger card follows the host theme (light / dark / auto); the test overlay is always a
 * warm "exam paper" sheet so puzzle canvases keep consistent contrast.
 */
export const STYLES = `
:host {
  --iq-paper: #F7F2E8;
  --iq-card: #FFFDF8;
  --iq-ink: #171A1F;
  --iq-muted: #6E675C;
  --iq-line: rgba(23, 26, 31, .13);
  --iq-line-strong: rgba(23, 26, 31, .3);
  --iq-accent: #E4572E;
  --iq-accent-soft: rgba(228, 87, 46, .1);
  --iq-teal: #177E79;
  --iq-gold: #E9A51B;
  --iq-mark-bg: #171A1F;
  --iq-mark-fg: #F6F0E4;
  --iq-font: "Avenir Next", "Segoe UI", system-ui, -apple-system, BlinkMacSystemFont, sans-serif;
  --iq-mono: ui-monospace, "SF Mono", "Cascadia Mono", Menlo, Consolas, monospace;
  display: block;
  width: 100%;
  max-width: 400px;
  font-family: var(--iq-font);
  color: var(--iq-ink);
  line-height: 1.4;
  text-align: left;
  -webkit-font-smoothing: antialiased;
  color-scheme: light;
}
:host([hidden]) { display: none; }
:host([theme="dark"]) {
  --iq-card: #1B1F25;
  --iq-ink: #F6F1E7;
  --iq-muted: #A79E90;
  --iq-line: rgba(255, 255, 255, .13);
  --iq-line-strong: rgba(255, 255, 255, .3);
  --iq-accent-soft: rgba(228, 87, 46, .18);
  --iq-mark-bg: #F6F0E4;
  --iq-mark-fg: #171A1F;
  color-scheme: dark;
}
@media (prefers-color-scheme: dark) {
  :host([theme="auto"]) {
    --iq-card: #1B1F25;
    --iq-ink: #F6F1E7;
    --iq-muted: #A79E90;
    --iq-line: rgba(255, 255, 255, .13);
    --iq-line-strong: rgba(255, 255, 255, .3);
    --iq-accent-soft: rgba(228, 87, 46, .18);
    --iq-mark-bg: #F6F0E4;
    --iq-mark-fg: #171A1F;
    color-scheme: dark;
  }
}
*, *::before, *::after { box-sizing: border-box; }
button { font: inherit; color: inherit; cursor: pointer; -webkit-tap-highlight-color: transparent; }
[hidden] { display: none !important; }
.iq-root { width: 100%; }

/* ---------- trigger card (reCAPTCHA-style) ---------- */
.iq-trigger {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  min-height: 76px;
  padding: 13px 14px 13px 16px;
  background: var(--iq-card);
  border: 1px solid var(--iq-line-strong);
  border-radius: 14px;
  text-align: left;
  box-shadow: 0 1px 0 rgba(23, 26, 31, .04), 0 14px 28px -22px rgba(23, 26, 31, .45);
  transition: border-color .18s ease, box-shadow .18s ease, transform .18s ease;
}
.iq-trigger:hover { border-color: var(--iq-ink); transform: translateY(-1px); box-shadow: 0 18px 30px -22px rgba(23, 26, 31, .55); }
.iq-trigger:active { transform: translateY(0); }
.iq-trigger:focus-visible { outline: 3px solid rgba(228, 87, 46, .4); outline-offset: 2px; }
.iq-box {
  position: relative;
  flex: 0 0 30px;
  width: 30px;
  height: 30px;
  display: grid;
  place-items: center;
  border: 2px solid var(--iq-ink);
  border-radius: 8px;
  transition: background-color .2s ease, border-color .2s ease, color .2s ease;
}
.iq-icon { width: 19px; height: 19px; display: none; }
.iq-spinner {
  display: none;
  width: 17px;
  height: 17px;
  border-radius: 50%;
  border: 2.5px solid rgba(228, 87, 46, .25);
  border-top-color: var(--iq-accent);
  animation: iq-spin .75s linear infinite;
}
.iq-root[data-state="starting"] .iq-box,
.iq-root[data-state="item"] .iq-box,
.iq-root[data-state="submitting"] .iq-box { border-color: var(--iq-accent); background: var(--iq-accent-soft); }
.iq-root[data-state="starting"] .iq-spinner,
.iq-root[data-state="item"] .iq-spinner,
.iq-root[data-state="submitting"] .iq-spinner { display: block; }
.iq-root[data-state="done-pass"] .iq-box { background: var(--iq-teal); border-color: var(--iq-teal); color: #fff; }
.iq-root[data-state="done-below"] .iq-box { background: var(--iq-gold); border-color: var(--iq-gold); color: #231804; }
.iq-root[data-state="done-pass"] .iq-icon-check,
.iq-root[data-state="done-below"] .iq-icon-check { display: block; }
.iq-root[data-state="invalid"] .iq-box,
.iq-root[data-state="error"] .iq-box { border-color: var(--iq-accent); background: var(--iq-accent-soft); color: var(--iq-accent); }
.iq-root[data-state="invalid"] .iq-icon-cross,
.iq-root[data-state="error"] .iq-icon-cross { display: block; }

.iq-trigger-copy { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.iq-title { font-size: 15.5px; font-weight: 650; letter-spacing: -.012em; line-height: 1.25; overflow-wrap: anywhere; }
.iq-sub { font-size: 12.5px; font-weight: 500; color: var(--iq-muted); line-height: 1.3; overflow-wrap: anywhere; }
.iq-brand {
  flex: none;
  display: flex;
  align-items: center;
  gap: 7px;
  align-self: stretch;
  padding-left: 11px;
  border-left: 1px solid var(--iq-line);
}
.iq-brand .iq-mark { width: 28px; height: 28px; flex: none; display: block; }
.iq-brand-text { display: flex; flex-direction: column; line-height: 1.05; }
.iq-brand-text b { font-size: 13px; font-weight: 750; letter-spacing: -.015em; }
.iq-brand-text i { font-style: normal; font-size: 9.5px; font-weight: 600; letter-spacing: .05em; text-transform: uppercase; color: var(--iq-muted); margin-top: 3px; }
@media (max-width: 370px) {
  .iq-brand-text { display: none; }
  .iq-brand { padding-left: 9px; }
}

/* ---------- overlay + sheet ---------- */
.iq-overlay {
  --paper: #F7F2E8;
  --sheet: #FCF9F3;
  --ink: #171A1F;
  --muted: #6E675C;
  --faint: #948A7C;
  --hair: rgba(23, 26, 31, .11);
  --hair-strong: rgba(23, 26, 31, .2);
  --accent: #E4572E;
  --teal: #177E79;
  --gold: #E9A51B;
  --iq-mark-bg: #171A1F;
  --iq-mark-fg: #F6F0E4;
  position: fixed;
  inset: 0;
  z-index: 2147483000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 14px;
  overflow-y: auto;
  background: rgba(10, 12, 15, .64);
  -webkit-backdrop-filter: blur(7px);
  backdrop-filter: blur(7px);
  color: var(--ink);
  font-family: var(--iq-font);
  font-size: 14px;
  line-height: 1.4;
  text-align: left;
  animation: iq-fade .18s ease both;
}
.iq-sheet {
  position: relative;
  width: min(100%, 504px);
  max-height: calc(100vh - 24px);
  overflow-y: auto;
  padding: 20px 22px 18px;
  background: var(--sheet);
  border-radius: 24px;
  box-shadow: 0 40px 90px -26px rgba(0, 0, 0, .6), 0 0 0 1px rgba(255, 255, 255, .5) inset;
  outline: none;
  animation: iq-rise .28s cubic-bezier(.2, .8, .2, 1) both;
  scrollbar-width: thin;
}
.iq-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 13px; }
.iq-head-brand { display: flex; align-items: center; gap: 8px; min-width: 0; }
.iq-head .iq-mark { width: 25px; height: 25px; flex: none; display: block; }
.iq-head-name { font-size: 14.5px; font-weight: 750; letter-spacing: -.015em; }
.iq-head-tag {
  font-size: 10px; font-weight: 650; letter-spacing: .065em; text-transform: uppercase;
  color: var(--muted); background: rgba(23, 26, 31, .06); padding: 3px 7px; border-radius: 999px; white-space: nowrap;
}
.iq-head-right { display: flex; align-items: center; gap: 8px; min-width: 0; }
.iq-counter {
  padding: 5px 9px; border-radius: 999px; white-space: nowrap;
  font-family: var(--iq-mono); font-size: 10.5px; font-weight: 600; color: #5C554B;
  background: #F0E9DD; border: 1px solid rgba(23, 26, 31, .07);
}
.iq-close {
  flex: none; width: 32px; height: 32px; display: grid; place-items: center;
  border: 1px solid var(--hair); border-radius: 50%; background: transparent; color: var(--muted);
  transition: background-color .15s ease, color .15s ease;
}
.iq-close:hover { background: rgba(23, 26, 31, .07); color: var(--ink); }
.iq-close:focus-visible { outline: 3px solid rgba(228, 87, 46, .4); outline-offset: 2px; }
.iq-close svg { width: 14px; height: 14px; display: block; }

/* ---------- timer ---------- */
.iq-timer { display: flex; align-items: center; gap: 10px; margin-bottom: 15px; }
.iq-timer-track { flex: 1; height: 6px; border-radius: 999px; background: #E9E1D4; overflow: hidden; }
.iq-timer-fill {
  width: 100%; height: 100%; border-radius: inherit; background: var(--accent);
  transform-origin: left center; will-change: transform; transition: background-color .25s ease;
}
.iq-timer-text {
  min-width: 42px; text-align: right; font-family: var(--iq-mono); font-size: 11.5px; font-weight: 650;
  color: #5C554B; font-variant-numeric: tabular-nums;
}
.iq-timer.is-flash .iq-timer-fill { background: var(--gold); }
.iq-timer.is-flash .iq-timer-text { color: #8A5A08; }
.iq-timer.is-low .iq-timer-fill { background: #C43A1C; }
.iq-timer.is-low .iq-timer-text { color: #B53318; }

/* ---------- body / loading ---------- */
.iq-body { min-height: 0; }
.iq-body > * { animation: iq-swap .24s ease both; }
.iq-loading { padding: 4px 0 2px; }
.iq-skel {
  position: relative; overflow: hidden; height: 12px; margin-bottom: 10px; border-radius: 8px; background: #EFE7DA;
}
.iq-skel::after {
  content: ""; position: absolute; inset: 0; transform: translateX(-100%);
  background: linear-gradient(90deg, transparent, rgba(255, 255, 255, .7), transparent);
  animation: iq-shimmer 1.35s ease-in-out infinite;
}
.iq-skel--title { width: 64%; height: 19px; }
.iq-skel--line { width: 36%; }
.iq-skel--canvas { height: 212px; margin: 16px 0 14px; border-radius: 18px; background: #F2ECE1; }
.iq-skel-row { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; }
.iq-skel-row .iq-skel { aspect-ratio: 1 / 1; height: auto; margin: 0; border-radius: 15px; background: #F2ECE1; }
.iq-loading-note {
  display: flex; align-items: center; justify-content: center; gap: 8px;
  margin: 16px 0 2px; font-size: 12.5px; font-weight: 600; color: var(--muted); letter-spacing: .01em;
}
.iq-loading-note .iq-spinner { display: block; width: 14px; height: 14px; border-width: 2px; }

/* ---------- item stage ---------- */
.iq-stage-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; margin-bottom: 11px; }
.iq-instruction { margin: 0; font-size: 18.5px; line-height: 1.28; font-weight: 680; letter-spacing: -.018em; color: var(--ink); text-wrap: balance; }
.iq-type-chip {
  flex: none; margin-top: 3px; padding: 4px 8px; border-radius: 999px; white-space: nowrap;
  font-size: 10.5px; font-weight: 650; letter-spacing: .015em; color: #5C554B;
  background: #F0E9DD; border: 1px solid rgba(23, 26, 31, .06);
}
.iq-canvas {
  position: relative; display: flex; align-items: center; justify-content: center; overflow: hidden;
  margin-bottom: 12px; padding: 9px; border-radius: 18px; border: 1px solid var(--hair);
  background-color: #FFFDF8;
  background-image: radial-gradient(rgba(23, 26, 31, .07) 1px, transparent 1.2px);
  background-size: 15px 15px;
}
.iq-canvas-svg { width: 100%; max-width: min(var(--iq-canvas-w, 300px), 100%); margin-inline: auto; }
.iq-canvas-svg svg { display: block; width: 100%; height: auto; }
.iq-canvas[data-kind="series"] .iq-canvas-svg { max-width: min(var(--iq-canvas-w, 440px), 100%); }
.iq-flash-badge {
  position: absolute; left: 12px; top: 11px; display: inline-flex; align-items: center; gap: 6px;
  padding: 4px 9px 4px 7px; border-radius: 999px; background: rgba(252, 249, 243, .92);
  border: 1px solid rgba(23, 26, 31, .1); font-size: 10px; font-weight: 750; letter-spacing: .07em; text-transform: uppercase; color: var(--ink);
}
.iq-flash-badge i { width: 7px; height: 7px; border-radius: 50%; background: var(--accent); }
.iq-memory-hidden {
  display: flex; align-items: center; gap: 11px; margin-bottom: 12px; padding: 12px 13px;
  border-radius: 16px; background: #F2ECE1; border: 1px dashed rgba(23, 26, 31, .18);
}
.iq-memory-icon { flex: none; width: 34px; height: 34px; display: grid; place-items: center; border-radius: 11px; background: #FFFDF8; color: var(--ink); }
.iq-memory-icon svg { width: 19px; height: 19px; display: block; }
.iq-memory-text { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.iq-memory-text b { font-size: 13px; font-weight: 700; letter-spacing: -.005em; }
.iq-memory-text span { font-size: 12px; color: var(--muted); }

.iq-options { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
.iq-opt {
  position: relative; display: flex; align-items: center; justify-content: center;
  aspect-ratio: 1 / 1; padding: 8px; background: #FFFFFF; border: 2px solid #E3D9CA; border-radius: 16px;
  transition: border-color .15s ease, transform .15s ease, box-shadow .15s ease, background-color .15s ease, opacity .2s ease;
}
.iq-opt:hover:not(:disabled) { border-color: #171A1F; transform: translateY(-2px); box-shadow: 0 12px 18px -13px rgba(23, 26, 31, .4); }
.iq-opt:active:not(:disabled) { transform: translateY(0) scale(.985); }
.iq-opt:focus-visible { outline: 3px solid rgba(228, 87, 46, .45); outline-offset: 2px; }
.iq-opt:disabled { cursor: default; }
.iq-opt.is-selected { border-color: var(--accent); background: #FFF3EC; box-shadow: 0 0 0 3px rgba(228, 87, 46, .15); }
.iq-opt.is-dim { opacity: .45; }
.iq-opt-svg { width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; pointer-events: none; }
.iq-opt-svg svg { display: block; width: 100%; height: 100%; }
.iq-opt-key {
  position: absolute; left: 7px; top: 6px; width: 19px; height: 19px; display: grid; place-items: center;
  border-radius: 6px; background: #F1EBE0; color: #746B5E; font-family: var(--iq-mono); font-size: 10px; font-weight: 700;
  transition: background-color .15s ease, color .15s ease; pointer-events: none;
}
.iq-opt:hover:not(:disabled) .iq-opt-key { background: #171A1F; color: #FFFDF8; }
.iq-opt.is-selected .iq-opt-key { background: var(--accent); color: #fff; }
.iq-hint { margin: 11px 0 0; text-align: center; font-size: 11.5px; font-weight: 500; color: #8E8476; }
.iq-hint span {
  margin-left: 4px; padding: 1px 5px; border-radius: 5px; background: #EFE8DC;
  font-family: var(--iq-mono); font-size: 10px; color: #6E675C;
}

/* ---------- result ---------- */
.iq-result { padding-top: 1px; }
.iq-result-top { display: flex; align-items: center; gap: 14px; margin-bottom: 14px; }
.iq-score-block { flex: 1 1 auto; min-width: 0; }
.iq-eyebrow { display: block; margin-bottom: 5px; font-size: 10.5px; font-weight: 700; letter-spacing: .075em; text-transform: uppercase; color: #8A7F71; }
.iq-score { display: flex; align-items: baseline; gap: 7px; line-height: .92; }
.iq-score-num { font-size: clamp(48px, 12vw, 64px); font-weight: 800; letter-spacing: -.05em; color: var(--ink); font-variant-numeric: tabular-nums; }
.iq-score-unit { font-family: var(--iq-mono); font-size: 13px; font-weight: 700; letter-spacing: .05em; color: #8A7F71; }
.iq-score-sub { margin: 9px 0 0; font-size: 12.5px; line-height: 1.45; color: #5C554B; }
.iq-score-sub b { color: var(--ink); font-weight: 700; }
.iq-bell { flex: 0 0 45%; max-width: 222px; color: var(--ink); }
.iq-bell svg { display: block; width: 100%; height: auto; overflow: visible; }
.iq-bell text { font-family: var(--iq-mono); font-size: 8.5px; fill: #9C9182; }
.iq-verdict { display: flex; align-items: center; gap: 11px; margin-bottom: 13px; padding: 11px 12px; border-radius: 14px; border: 1px solid; }
.iq-verdict--pass { background: #E8F4F0; border-color: rgba(23, 126, 121, .24); color: #0F5B57; }
.iq-verdict--below { background: #FBF0DB; border-color: rgba(190, 131, 15, .28); color: #74500F; }
.iq-verdict-icon { flex: none; width: 28px; height: 28px; display: grid; place-items: center; border-radius: 50%; }
.iq-verdict-icon svg { width: 16px; height: 16px; display: block; }
.iq-verdict--pass .iq-verdict-icon { background: var(--teal); color: #fff; }
.iq-verdict--below .iq-verdict-icon { background: #D99A22; color: #2A1D04; }
.iq-verdict b { display: block; font-size: 13.5px; font-weight: 700; letter-spacing: -.005em; }
.iq-verdict span { display: block; margin-top: 1px; font-size: 12px; line-height: 1.4; opacity: .9; }
.iq-subs { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; margin-bottom: 15px; }
.iq-sub-item { padding: 9px 10px 10px; border-radius: 12px; background: #F3EDE2; }
.iq-sub-label { display: block; margin-bottom: 2px; font-size: 10.5px; font-weight: 600; color: #7C7264; }
.iq-sub-val { font-family: var(--iq-mono); font-size: 15px; font-weight: 700; color: var(--ink); }
.iq-sub-bar { height: 3px; margin-top: 7px; border-radius: 99px; background: #E0D5C4; overflow: hidden; }
.iq-sub-bar i { display: block; height: 100%; border-radius: inherit; background: #171A1F; }
.iq-actions { display: flex; align-items: center; gap: 10px; }
.iq-btn {
  flex: 1 1 0; min-height: 44px; padding: 11px 16px; border: 0; border-radius: 12px;
  font-size: 14px; font-weight: 650; letter-spacing: -.005em; transition: transform .14s ease, background-color .15s ease, box-shadow .15s ease;
}
.iq-btn:active { transform: translateY(1px); }
.iq-btn:focus-visible { outline: 3px solid rgba(228, 87, 46, .45); outline-offset: 2px; }
.iq-btn--primary { background: #171A1F; color: #FFFDF8; box-shadow: 0 12px 20px -15px rgba(23, 26, 31, .7); }
.iq-btn--primary:hover { background: #2A3038; }
.iq-btn--ghost { background: transparent; color: #4E483F; border: 1px solid rgba(23, 26, 31, .17); }
.iq-btn--ghost:hover { background: rgba(23, 26, 31, .05); }
.iq-fineprint { margin: 12px 0 0; text-align: center; font-size: 10.5px; line-height: 1.45; color: #918779; }

/* ---------- message states (invalid / error) ---------- */
.iq-message { padding: 8px 4px 4px; text-align: center; }
.iq-message-icon {
  width: 52px; height: 52px; display: grid; place-items: center; margin: 0 auto 13px;
  border-radius: 16px; background: #FBEAE3; color: var(--accent);
}
.iq-message-icon svg { width: 25px; height: 25px; display: block; }
.iq-message h3 { margin: 0 0 6px; font-size: 20px; line-height: 1.2; font-weight: 720; letter-spacing: -.025em; color: var(--ink); }
.iq-message p { max-width: 38ch; margin: 0 auto 13px; font-size: 13px; line-height: 1.5; color: var(--muted); }
.iq-flags { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px; margin: 0 0 16px; }
.iq-flag {
  padding: 3px 7px; border-radius: 6px; background: #F4EDE3; border: 1px solid rgba(23, 26, 31, .07);
  font-family: var(--iq-mono); font-size: 10px; font-weight: 600; color: #7A5D4C;
}
.iq-message .iq-actions { max-width: 300px; margin: 0 auto; }

/* ---------- warning toast ---------- */
.iq-warning {
  position: absolute; left: 50%; bottom: 16px; z-index: 5; transform: translateX(-50%);
  display: flex; align-items: center; gap: 8px; width: max-content; max-width: calc(100% - 28px);
  padding: 10px 14px; border-radius: 12px; background: #171A1F; color: #FFFDF8;
  font-size: 12.5px; font-weight: 550; line-height: 1.35; text-align: left;
  box-shadow: 0 16px 34px -14px rgba(0, 0, 0, .55); animation: iq-swap .2s ease both;
}
.iq-warning::before { content: ""; flex: none; width: 8px; height: 8px; border-radius: 50%; background: var(--gold); }

/* ---------- responsive ---------- */
@media (max-width: 520px) {
  .iq-sheet { padding: 16px 16px 15px; border-radius: 20px; }
  .iq-head { margin-bottom: 11px; }
  .iq-head-tag { display: none; }
  .iq-instruction { font-size: 16.5px; }
  .iq-canvas { padding: 6px; margin-bottom: 10px; border-radius: 16px; }
  .iq-canvas-svg { max-width: min(var(--iq-canvas-w, 300px), 224px); }
  .iq-options { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .iq-opt { aspect-ratio: auto; height: 98px; padding: 6px; border-radius: 14px; }
  .iq-opt-key { left: 5px; top: 5px; width: 17px; height: 17px; font-size: 9.5px; }
  .iq-skel--canvas { height: 196px; }
  .iq-skel-row { grid-template-columns: repeat(2, 1fr); }
  .iq-skel-row .iq-skel { aspect-ratio: auto; height: 86px; }
  .iq-result-top { gap: 8px; }
  .iq-score-sub { font-size: 12px; }
  .iq-subs { gap: 6px; }
  .iq-sub-item { padding: 8px 8px 9px; }
  .iq-sub-label { font-size: 10px; }
  .iq-sub-val { font-size: 14px; }
}

/* ---------- motion ---------- */
@keyframes iq-fade { from { opacity: 0; } to { opacity: 1; } }
@keyframes iq-rise { from { opacity: 0; transform: translateY(14px) scale(.985); } to { opacity: 1; transform: none; } }
@keyframes iq-swap { from { opacity: 0; transform: translateY(7px); } to { opacity: 1; transform: none; } }
@keyframes iq-spin { to { transform: rotate(360deg); } }
@keyframes iq-shimmer { to { transform: translateX(100%); } }
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: .001ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: .001ms !important;
  }
}
`;
