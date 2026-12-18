import type {
  AnswerResponse,
  ClientItem,
  SessionStartResponse,
  TelemetryInput,
  WidgetResult,
} from '@iqaptcha/core';
import { barWidth, bellSvg, esc, percentileLabel } from './format';
import { ICON_ALERT, ICON_CHECK, ICON_CLOSE, ICON_CROSS, ICON_EYE_OFF, MARK_SVG } from './icons';
import { STYLES } from './styles';

export const IQ_CAPTCHA_TAG = 'iq-captcha';

const LEAVE_DEDUPE_MS = 700;

type Phase = 'idle' | 'starting' | 'item' | 'submitting' | 'done' | 'invalid' | 'error';
type Kind = ClientItem['type'];
type Telemetry = Required<TelemetryInput>;

const CANVAS_WIDTH: Record<Kind, string> = {
  matrix: '292px',
  rotation: '262px',
  series: '436px',
  memory: '238px',
};

const TYPE_LABEL: Record<Kind, string> = {
  matrix: 'Pattern matrix',
  rotation: 'Mental rotation',
  series: 'Sequence',
  memory: 'Memory flash',
};

const FLAG_LABEL: Record<string, string> = {
  left_test: 'left test',
  left_test_multiple: 'left test ×2',
  rapid_response: 'rapid response',
  synthetic_input: 'synthetic input',
  timeout: 'timeout',
  automation_suspected: 'automation suspected',
};

function nowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now();
}

function raf(cb: FrameRequestCallback): number {
  if (typeof requestAnimationFrame === 'function') return requestAnimationFrame(cb);
  return setTimeout(() => cb(nowMs()), 16) as unknown as number;
}

function caf(id: number): void {
  if (typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(id);
    return;
  }
  clearTimeout(id as unknown as ReturnType<typeof setTimeout>);
}

function zeroTelemetry(): Telemetry {
  return { leave_events: 0, synthetic_events: 0, pointer_events: 0, key_events: 0, touch_events: 0 };
}

/** When embedded via <script src=".../widget.js">, default the API origin to the script's origin. */
function detectDefaultApiBase(): string {
  try {
    const doc = (globalThis as { document?: Document }).document;
    const script = doc?.currentScript as HTMLScriptElement | null | undefined;
    if (script && typeof script.src === 'string' && script.src) {
      return new URL(script.src).origin;
    }
  } catch {
    /* fall through to the dev default */
  }
  return 'http://localhost:8787';
}

const DEFAULT_API_BASE = detectDefaultApiBase();

class WidgetApiError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'WidgetApiError';
    this.code = code;
  }
}

/**
 * <iq-captcha site-key="..." api-base="https://api.example.com" theme="light|dark|auto">
 *
 * A dependency-free, form-associated Web Component. It renders a reCAPTCHA-style trigger,
 * opens an adaptive test sheet in a fixed overlay, detects focus loss, and emits:
 *   iqaptcha:start, iqaptcha:warning, iqaptcha:success, iqaptcha:fail, iqaptcha:error, iqaptcha:reset
 */
export class IQCaptchaElement extends HTMLElement {
  static formAssociated = true;

  static get observedAttributes(): string[] {
    return ['site-key', 'api-base', 'theme', 'name'];
  }

  private readonly internals: ElementInternals | null;
  private readonly shadow: ShadowRoot;
  private mounted = false;
  private globalAttached = false;

  // persistent shadow elements
  private root!: HTMLElement;
  private triggerEl!: HTMLButtonElement;
  private titleEl!: HTMLElement;
  private subEl!: HTMLElement;
  private overlay!: HTMLElement;
  private sheet!: HTMLElement;
  private counter!: HTMLElement;
  private timerWrap!: HTMLElement;
  private timerFill!: HTMLElement;
  private timerText!: HTMLElement;
  private body!: HTMLElement;
  private live!: HTMLElement;
  private warning!: HTMLElement;

  // state machine
  private phase: Phase = 'idle';
  private runId = 0;
  private item: ClientItem | null = null;
  private sessionToken = '';
  private token: string | null = null;
  private result: WidgetResult | null = null;
  private site: { name: string; min_iq: number } | null = null;

  // timers
  private rafId = 0;
  private itemShownAt = 0;
  private itemDeadline = 0;
  private flashEndsAt = 0;
  private optionsRevealed = false;
  private submitLock = false;
  private autoSubmitted = false;
  private lastTimerLabel = '';
  private warningTimer: number | null = null;

  // client-attested telemetry (secondary to server-measured timing)
  private tel: Telemetry = zeroTelemetry();
  private lastLeaveAt = -1e9;

  constructor() {
    super();
    this.shadow = this.attachShadow({ mode: 'open' });
    try {
      this.internals = typeof this.attachInternals === 'function' ? this.attachInternals() : null;
    } catch {
      this.internals = null;
    }
  }

  // -------------------------------------------------------------------------
  // Lifecycle
  // -------------------------------------------------------------------------

  connectedCallback(): void {
    if (!this.mounted) this.build();
    this.attachGlobal();
  }

  disconnectedCallback(): void {
    this.detachGlobal();
    if (this.isActive()) {
      this.abortToIdle(false);
    } else {
      this.runId += 1;
      this.cancelTicker();
      this.hideWarning();
      this.hideOverlay();
    }
  }

  attributeChangedCallback(name: string, oldValue: string | null, newValue: string | null): void {
    if (oldValue === newValue || !this.mounted) return;
    if ((name === 'site-key' || name === 'api-base') && this.phase !== 'idle') {
      this.abortToIdle(true);
    }
  }

  formResetCallback(): void {
    this.reset();
  }

  formDisabledCallback(disabled: boolean): void {
    if (this.mounted) this.triggerEl.disabled = disabled;
  }

  // -------------------------------------------------------------------------
  // Public API
  // -------------------------------------------------------------------------

  /** Current signed result token, or null when no verified test is complete. */
  get responseToken(): string | null {
    return this.getResponse();
  }

  getResponse(): string | null {
    return this.phase === 'done' && this.token ? this.token : null;
  }

  /** Return the widget to its idle trigger and clear any result / form value. */
  reset(): void {
    if (!this.mounted) return;
    this.abortToIdle(true);
    this.focusEl(this.triggerEl);
  }

  /** Same as clicking the trigger: starts a test, or re-opens a completed result. */
  open(): void {
    this.onTriggerClick();
  }

  // -------------------------------------------------------------------------
  // Rendering: static skeleton
  // -------------------------------------------------------------------------

  private build(): void {
    this.mounted = true;
    this.shadow.innerHTML = `
      <style>${STYLES}</style>
      <div class="iq-root" data-state="idle">
        <button class="iq-trigger" type="button" part="trigger" aria-label="Start IQaptcha cognitive verification">
          <span class="iq-box" aria-hidden="true">${ICON_CHECK}${ICON_CROSS}<span class="iq-spinner"></span></span>
          <span class="iq-trigger-copy">
            <span class="iq-title">I'm not a robot</span>
            <span class="iq-sub">Measure IQ to continue</span>
          </span>
          <span class="iq-brand" aria-hidden="true">
            ${MARK_SVG}
            <span class="iq-brand-text"><b>IQaptcha</b><i>Cognitive check</i></span>
          </span>
        </button>
        <div class="iq-overlay" part="overlay" hidden>
          <div class="iq-sheet" role="dialog" aria-modal="true" aria-label="IQaptcha cognitive verification" tabindex="-1">
            <header class="iq-head">
              <div class="iq-head-brand">
                ${MARK_SVG}
                <span class="iq-head-name">IQaptcha</span>
                <span class="iq-head-tag">Adaptive</span>
              </div>
              <div class="iq-head-right">
                <span class="iq-counter" hidden></span>
                <button class="iq-close" type="button" data-action="close" aria-label="Close test">${ICON_CLOSE}</button>
              </div>
            </header>
            <div class="iq-timer" hidden>
              <div class="iq-timer-track"><div class="iq-timer-fill"></div></div>
              <span class="iq-timer-text" aria-hidden="true"></span>
            </div>
            <div class="iq-body"></div>
            <div class="iq-live" role="status" aria-live="polite" style="position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0;padding:0"></div>
            <div class="iq-warning" role="alert" hidden></div>
          </div>
        </div>
      </div>`;

    const q = <T extends Element>(selector: string): T => {
      const el = this.shadow.querySelector(selector);
      if (!el) throw new Error(`IQaptcha widget template error: missing ${selector}`);
      return el as T;
    };

    this.root = q<HTMLElement>('.iq-root');
    this.triggerEl = q<HTMLButtonElement>('.iq-trigger');
    this.titleEl = q<HTMLElement>('.iq-title');
    this.subEl = q<HTMLElement>('.iq-sub');
    this.overlay = q<HTMLElement>('.iq-overlay');
    this.sheet = q<HTMLElement>('.iq-sheet');
    this.counter = q<HTMLElement>('.iq-counter');
    this.timerWrap = q<HTMLElement>('.iq-timer');
    this.timerFill = q<HTMLElement>('.iq-timer-fill');
    this.timerText = q<HTMLElement>('.iq-timer-text');
    this.body = q<HTMLElement>('.iq-body');
    this.live = q<HTMLElement>('.iq-live');
    this.warning = q<HTMLElement>('.iq-warning');

    this.triggerEl.addEventListener('click', this.onTriggerClick);
    this.overlay.addEventListener('click', this.onOverlayClick);
    this.overlay.addEventListener('pointerdown', this.onPointerDown, true);
    this.overlay.addEventListener('pointermove', this.onPointerMove, { passive: true });
    this.overlay.addEventListener('touchstart', this.onTouchStart, { passive: true });
  }

  // -------------------------------------------------------------------------
  // Global listeners
  // -------------------------------------------------------------------------

  private attachGlobal(): void {
    if (this.globalAttached) return;
    this.globalAttached = true;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  private detachGlobal(): void {
    if (!this.globalAttached) return;
    this.globalAttached = false;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
  }

  private readonly onTriggerClick = (): void => {
    if (this.phase === 'idle' || this.phase === 'error' || this.phase === 'invalid') {
      void this.start();
      return;
    }
    if (this.phase === 'done' && this.result) {
      this.openOverlay();
      this.presentResult();
      return;
    }
    this.openOverlay(false);
  };

  private readonly onOverlayClick = (e: MouseEvent): void => {
    const path = typeof e.composedPath === 'function' ? e.composedPath() : [];
    const target = (path[0] ?? e.target) as Element | null;
    if (!target || typeof target.closest !== 'function') return;

    const actionEl = target.closest('[data-action]') as HTMLElement | null;
    if (actionEl) {
      const action = actionEl.getAttribute('data-action');
      if (action === 'close') this.closeOverlay();
      else if (action === 'retry') void this.start();
      return;
    }

    const opt = target.closest('.iq-opt') as HTMLElement | null;
    if (opt && this.phase === 'item' && this.optionsRevealed && !this.submitLock) {
      const index = Number(opt.getAttribute('data-i'));
      if (!Number.isInteger(index)) return;
      if (!e.isTrusted) this.tel.synthetic_events += 1;
      this.submitAnswer(index);
    }
  };

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (this.overlay.hidden) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      this.closeOverlay();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (this.phase !== 'item' || !this.optionsRevealed || this.submitLock) return;
    const map: Record<string, number> = { '1': 0, '2': 1, '3': 2, '4': 3 };
    const index = map[e.key];
    if (index === undefined) return;
    e.preventDefault();
    this.tel.key_events += 1;
    if (!e.isTrusted) this.tel.synthetic_events += 1;
    this.submitAnswer(index);
  };

  private readonly onWindowBlur = (): void => {
    this.registerLeave();
  };

  private readonly onVisibilityChange = (): void => {
    if (document.visibilityState === 'hidden' || document.hidden) this.registerLeave();
  };

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (!this.isActive()) return;
    this.tel.pointer_events += 1;
    if (!e.isTrusted) this.tel.synthetic_events += 1;
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    if (!this.isActive() || !e.isTrusted) return;
    if (this.tel.pointer_events < 1_000_000) this.tel.pointer_events += 1;
  };

  private readonly onTouchStart = (): void => {
    if (!this.isActive()) return;
    if (this.tel.touch_events < 1_000_000) this.tel.touch_events += 1;
  };

  // -------------------------------------------------------------------------
  // Session lifecycle
  // -------------------------------------------------------------------------

  private isActive(): boolean {
    return this.phase === 'starting' || this.phase === 'item' || this.phase === 'submitting';
  }

  private async start(): Promise<void> {
    const siteKey = (this.getAttribute('site-key') ?? '').trim();
    this.resetState();
    const runId = this.runId;
    this.openOverlay();
    this.counter.hidden = true;
    this.timerWrap.hidden = true;

    if (!siteKey) {
      this.setPhase('error');
      this.presentError(
        'Widget configuration issue',
        'Add a site-key attribute to the <iq-captcha> element to start verifying users.',
        false,
      );
      this.announce('Configuration error: missing site key.');
      this.dispatch('iqaptcha:error', { code: 'missing-site-key', message: 'Missing site-key attribute.' });
      return;
    }

    this.setPhase('starting');
    this.presentLoading();

    try {
      const res = await this.api<SessionStartResponse>('/api/v1/session/start', { site_key: siteKey });
      if (runId !== this.runId) return;
      this.sessionToken = res.session_token;
      this.site = { name: res.site.name, min_iq: res.site.min_iq };
      this.dispatch('iqaptcha:start', { siteKey, sessionId: res.session_id });
      this.showItem(res.item);
    } catch (err) {
      if (runId !== this.runId) return;
      this.handleApiError(err);
    }
  }

  private showItem(item: ClientItem): void {
    const t = nowMs();
    this.item = item;
    this.submitLock = false;
    this.autoSubmitted = false;
    this.optionsRevealed = false;
    this.itemShownAt = t;
    const flashMs = item.type === 'memory' && typeof item.flash_ms === 'number' ? Math.max(0, item.flash_ms) : 0;
    this.flashEndsAt = t + flashMs;
    this.itemDeadline = t + Math.max(1, item.budget_ms);
    this.lastTimerLabel = '';
    this.hideWarning();

    this.counter.hidden = false;
    this.counter.textContent = `Question ${item.number} of up to ${item.max_items}`;
    this.timerWrap.hidden = false;
    this.timerWrap.classList.remove('is-low', 'is-flash');
    this.timerFill.style.transform = 'scaleX(1)';

    this.setPhase('item');
    this.renderItem(item);
    this.updateTimer(item.budget_ms, t);
    this.announce(`Question ${item.number} of up to ${item.max_items}. ${item.instruction}`);

    if (this.tel.leave_events >= 2) {
      this.maybeAbortForLeaves();
      return;
    }
    this.cancelTicker();
    this.rafId = raf(this.tick);
  }

  private cancelTicker(): void {
    if (this.rafId) {
      caf(this.rafId);
      this.rafId = 0;
    }
  }

  private readonly tick = (): void => {
    if (this.phase !== 'item' || !this.item) return;
    const t = nowMs();
    if (this.item.type === 'memory' && !this.optionsRevealed && t >= this.flashEndsAt) {
      this.revealOptions();
    }
    const remaining = Math.max(0, this.itemDeadline - t);
    this.updateTimer(remaining, t);
    if (remaining <= 0) {
      if (!this.autoSubmitted) {
        this.autoSubmitted = true;
        this.submitAnswer(null);
      }
      return;
    }
    this.rafId = raf(this.tick);
  };

  private submitAnswer(index: number | null): void {
    if (this.phase !== 'item' || this.submitLock || !this.item) return;
    const item = this.item;
    const runId = this.runId;
    this.submitLock = true;
    this.autoSubmitted = true;
    this.cancelTicker();

    const clientElapsed = Math.max(0, Math.round(nowMs() - this.itemShownAt));
    const buttons = Array.from(this.body.querySelectorAll<HTMLButtonElement>('.iq-opt'));
    buttons.forEach((btn, i) => {
      btn.disabled = true;
      if (i === index) btn.classList.add('is-selected');
      else if (index !== null) btn.classList.add('is-dim');
    });
    if (index !== null) this.announce('Answer selected. Loading the next question.');
    this.setPhase('submitting');

    const payload = {
      session_token: this.sessionToken,
      item_id: item.id,
      answer_index: index,
      response_time_ms: clientElapsed,
      telemetry: { ...this.tel },
    };

    void (async () => {
      try {
        const res = await this.api<AnswerResponse>('/api/v1/session/next', payload);
        if (runId !== this.runId) return;
        if (res.done) {
          this.handleDone(runId, res.token, res.result);
          return;
        }
        this.sessionToken = res.session_token;
        this.showItem(res.item);
      } catch (err) {
        if (runId !== this.runId) return;
        this.handleApiError(err);
      }
    })();
  }

  private handleDone(runId: number, token: string, result: WidgetResult): void {
    if (runId !== this.runId) return;
    this.cancelTicker();
    this.item = null;
    this.hideWarning();

    // Failsafe: if the user left a second time while the final answer was in flight,
    // discard the would-be token locally and present an invalidation instead.
    if (this.tel.leave_events >= 2) {
      this.handleLocalInvalidation();
      return;
    }

    this.result = result;
    this.token = token;

    if (result.integrity === 'passed' && result.iq_score !== null && result.subscores !== null) {
      this.setFormValue(token);
      this.setPhase('done');
      this.presentResult();
      this.dispatch('iqaptcha:success', { token, result });
    } else {
      this.token = null;
      this.setFormValue(null);
      this.setPhase('invalid');
      this.presentInvalid(result);
      this.dispatch('iqaptcha:fail', { token, result });
    }
  }

  private handleLocalInvalidation(): void {
    const base = this.result;
    const flags = Array.from(
      new Set<string>([...(base?.integrity_flags ?? []), 'left_test', 'left_test_multiple']),
    ) as WidgetResult['integrity_flags'];
    const failed: WidgetResult = {
      integrity: 'failed',
      integrity_flags: flags,
      iq_score: null,
      percentile: null,
      confidence_interval: null,
      subscores: null,
      min_iq: base?.min_iq ?? this.site?.min_iq ?? 0,
      passed_threshold: false,
      items_administered: base?.items_administered ?? 0,
      duration_ms: base?.duration_ms ?? 0,
    };
    this.token = null;
    this.setFormValue(null);
    this.hideWarning();
    this.setPhase('invalid');
    this.presentInvalid(failed);
    this.dispatch('iqaptcha:fail', { token: null, result: failed });
  }

  private handleApiError(err: unknown): void {
    const code = err instanceof WidgetApiError ? err.code : 'unknown';
    let title = 'Verification interrupted';
    let message = 'Something went wrong while scoring your test. Start a new test to continue.';
    let canRetry = true;

    if (code === 'network') {
      title = 'Connection lost';
      message = "We couldn't reach the IQaptcha service. Check your connection and try again.";
    } else if (code === 'invalid-site-key' || code === 'missing-site-key') {
      title = 'Widget configuration issue';
      message = err instanceof Error ? err.message : 'This site key is not recognised.';
      canRetry = false;
    } else if (code === 'session-expired' || code === 'invalid-session' || code === 'session-already-used') {
      title = 'Session expired';
      message = 'Your test session timed out. Start a new test to continue.';
    } else if (err instanceof Error && err.message) {
      message = err.message;
    }

    this.cancelTicker();
    this.counter.hidden = true;
    this.timerWrap.hidden = true;
    this.hideWarning();
    this.setPhase('error');
    this.presentError(title, message, canRetry);
    this.dispatch('iqaptcha:error', { code, message });
  }

  // -------------------------------------------------------------------------
  // Rendering: body states
  // -------------------------------------------------------------------------

  private renderItem(item: ClientItem): void {
    const isMemory = item.type === 'memory';
    const kindLabel = item.type === 'rotation' && item.tier >= 7 ? 'Cube rotation' : TYPE_LABEL[item.type];
    this.body.innerHTML = `
      <section class="iq-stage">
        <div class="iq-stage-top">
          <p class="iq-instruction"></p>
          <span class="iq-type-chip"></span>
        </div>
        <div class="iq-canvas" data-kind="${item.type}">
          <div class="iq-canvas-svg" style="--iq-canvas-w:${CANVAS_WIDTH[item.type]}">${item.stem_svg}</div>
          ${isMemory ? '<div class="iq-flash-badge"><i></i>Memorize</div>' : ''}
        </div>
        <div class="iq-memory-hidden" hidden>
          <span class="iq-memory-icon">${ICON_EYE_OFF}</span>
          <div class="iq-memory-text"><b>Pattern hidden</b><span>Pick the transformed grid.</span></div>
        </div>
        <div class="iq-options" role="group" aria-label="Answer options" hidden></div>
        <p class="iq-hint" hidden>Choose one <span>or press 1–4</span></p>
      </section>`;

    const instruction = this.body.querySelector('.iq-instruction');
    if (instruction) instruction.textContent = item.instruction;
    const chip = this.body.querySelector('.iq-type-chip');
    if (chip) chip.textContent = kindLabel;

    if (!isMemory) this.revealOptions();
  }

  private revealOptions(): void {
    const item = this.item;
    if (!item || this.optionsRevealed) return;
    this.optionsRevealed = true;
    const optionsEl = this.body.querySelector('.iq-options');
    if (!optionsEl) return;
    const count = item.options.length;
    optionsEl.innerHTML = item.options
      .map(
        (svg, i) =>
          `<button class="iq-opt" type="button" data-i="${i}" aria-label="Option ${i + 1} of ${count}">` +
          `<span class="iq-opt-svg">${svg}</span><span class="iq-opt-key" aria-hidden="true">${i + 1}</span></button>`,
      )
      .join('');
    optionsEl.removeAttribute('hidden');
    const hint = this.body.querySelector('.iq-hint');
    if (hint) hint.removeAttribute('hidden');

    if (item.type === 'memory') {
      const canvas = this.body.querySelector('.iq-canvas');
      if (canvas) canvas.setAttribute('hidden', '');
      const hiddenBox = this.body.querySelector('.iq-memory-hidden');
      if (hiddenBox) hiddenBox.removeAttribute('hidden');
      this.announce('Pattern hidden. Choose the transformed grid.');
    }
  }

  private updateTimer(remainingMs: number, now: number): void {
    const item = this.item;
    if (!item) return;
    const ratio = Math.max(0, Math.min(1, remainingMs / Math.max(1, item.budget_ms)));
    this.timerFill.style.transform = `scaleX(${ratio.toFixed(4)})`;
    const flashing = item.type === 'memory' && !this.optionsRevealed && now < this.flashEndsAt;
    this.timerWrap.classList.toggle('is-flash', flashing);
    this.timerWrap.classList.toggle('is-low', ratio <= 0.25 && !flashing);
    const secs = remainingMs / 1000;
    const label = secs >= 10 ? `${Math.ceil(secs)}s` : `${secs.toFixed(1)}s`;
    if (label !== this.lastTimerLabel) {
      this.timerText.textContent = label;
      this.lastTimerLabel = label;
    }
  }

  private presentLoading(): void {
    this.counter.hidden = true;
    this.timerWrap.hidden = true;
    this.body.innerHTML = `
      <div class="iq-loading" aria-hidden="true">
        <div class="iq-skel iq-skel--title"></div>
        <div class="iq-skel iq-skel--line"></div>
        <div class="iq-skel iq-skel--canvas"></div>
        <div class="iq-skel-row"><div class="iq-skel"></div><div class="iq-skel"></div><div class="iq-skel"></div><div class="iq-skel"></div></div>
      </div>
      <p class="iq-loading-note"><span class="iq-spinner"></span>Building your adaptive test…</p>`;
    this.announce('Starting your adaptive cognitive test.');
  }

  private presentResult(): void {
    const r = this.result;
    if (!r || r.iq_score === null || r.subscores === null) return;
    const iq = r.iq_score;
    const passed = r.passed_threshold;
    const minIq = r.min_iq;
    const ci = r.confidence_interval;
    const ciText = ci ? `95% CI ${ci.lower}–${ci.upper} (±${ci.margin})` : '';
    const siteName = this.site?.name ?? 'Site';

    this.counter.hidden = true;
    this.timerWrap.hidden = true;

    const subDefs: Array<[string, number]> = [
      ['Fluid', r.subscores.fluid_reasoning],
      ['Spatial', r.subscores.spatial_processing],
      ['Memory', r.subscores.working_memory],
      ['Speed', r.subscores.processing_speed],
    ];
    const subHtml = subDefs
      .map(
        ([label, val]) =>
          `<div class="iq-sub-item"><span class="iq-sub-label">${label}</span><span class="iq-sub-val">${val}</span>` +
          `<div class="iq-sub-bar"><i style="width:${barWidth(val)}%"></i></div></div>`,
      )
      .join('');

    const verdict = passed
      ? `<div class="iq-verdict iq-verdict--pass"><span class="iq-verdict-icon">${ICON_CHECK}</span>` +
        `<div><b>${esc(siteName)} access granted</b><span>Your score clears the IQ ${minIq}+ threshold for this site.</span></div></div>`
      : `<div class="iq-verdict iq-verdict--below"><span class="iq-verdict-icon">${ICON_ALERT}</span>` +
        `<div><b>Below the IQ ${minIq} threshold</b><span>You scored IQ ${iq}. Retake the test, or continue with this verified result.</span></div></div>`;

    const actions = passed
      ? '<button class="iq-btn iq-btn--primary" type="button" data-action="close">Continue</button>'
      : '<button class="iq-btn iq-btn--primary" type="button" data-action="retry">Try again</button>' +
        '<button class="iq-btn iq-btn--ghost" type="button" data-action="close">Done</button>';

    this.body.innerHTML = `
      <section class="iq-result" aria-label="Your IQaptcha result">
        <div class="iq-result-top">
          <div class="iq-score-block">
            <span class="iq-eyebrow">Verified cognitive estimate</span>
            <div class="iq-score"><span class="iq-score-num">${iq}</span><span class="iq-score-unit">IQ</span></div>
            <p class="iq-score-sub"><b>${esc(percentileLabel(r.percentile ?? 0))}</b>${ciText ? ` · ${ciText}` : ''}</p>
          </div>
          <div class="iq-bell">${bellSvg(iq)}</div>
        </div>
        ${verdict}
        <div class="iq-subs" aria-label="Indicative subscores">${subHtml}</div>
        <div class="iq-actions">${actions}</div>
        <p class="iq-fineprint">Screening estimate of fluid reasoning — speeded, non-verbal, 5–7 items. Not a clinical IQ test.</p>
      </section>`;

    this.announce(`IQ ${iq}. ${percentileLabel(r.percentile ?? 0)}. ${passed ? 'Threshold met.' : 'Below the site threshold.'}`);
    this.focusPrimary();
  }

  private presentInvalid(result: WidgetResult): void {
    this.counter.hidden = true;
    this.timerWrap.hidden = true;
    const flags = result.integrity_flags ?? [];
    const leftMultiple = flags.includes('left_test_multiple');
    const automation = flags.includes('automation_suspected');
    let message: string;
    if (leftMultiple && automation) {
      message = 'The test was left and some responses arrived too quickly, so this attempt was invalidated and no score was issued.';
    } else if (leftMultiple) {
      message = 'You left the test more than once, so this attempt was invalidated and no score was issued.';
    } else if (automation) {
      message = 'Responses arrived faster than a human could answer, so this attempt was stopped and no score was issued.';
    } else {
      message = 'This attempt could not be verified. Start a new test to try again.';
    }
    const chips = flags.map((flag) => `<span class="iq-flag">${esc(FLAG_LABEL[flag] ?? flag)}</span>`).join('');
    this.body.innerHTML = `
      <div class="iq-message">
        <div class="iq-message-icon">${ICON_ALERT}</div>
        <h3>We couldn't verify this attempt</h3>
        <p>${esc(message)}</p>
        ${chips ? `<div class="iq-flags">${chips}</div>` : ''}
        <div class="iq-actions"><button class="iq-btn iq-btn--primary" type="button" data-action="retry">Start a new test</button></div>
      </div>`;
    this.announce(`Session invalidated. ${message}`);
    this.focusPrimary();
  }

  private presentError(title: string, message: string, canRetry: boolean): void {
    this.body.innerHTML = `
      <div class="iq-message">
        <div class="iq-message-icon">${ICON_ALERT}</div>
        <h3>${esc(title)}</h3>
        <p>${esc(message)}</p>
        ${
          canRetry
            ? '<div class="iq-actions"><button class="iq-btn iq-btn--primary" type="button" data-action="retry">Try again</button></div>'
            : ''
        }
      </div>`;
    this.announce(`${title}. ${message}`);
    this.focusPrimary();
  }

  // -------------------------------------------------------------------------
  // Integrity: focus loss (tab switch / window blur) and warning toast
  // -------------------------------------------------------------------------

  private registerLeave(): void {
    if (!this.isActive()) return;
    const t = nowMs();
    if (t - this.lastLeaveAt < LEAVE_DEDUPE_MS) return;
    this.lastLeaveAt = t;
    this.tel.leave_events += 1;
    this.dispatch('iqaptcha:warning', { type: 'left_test', count: this.tel.leave_events });

    if (this.tel.leave_events < 2) {
      this.showWarning('Stay on this test. Leaving again will invalidate your result.');
    } else {
      this.showWarning('Session invalidated: you left the test.');
      this.maybeAbortForLeaves();
    }
  }

  private maybeAbortForLeaves(): void {
    if (this.tel.leave_events < 2) return;
    if (this.phase === 'item' && !this.submitLock) this.submitAnswer(null);
  }

  private showWarning(text: string): void {
    this.warning.textContent = text;
    this.warning.hidden = false;
    if (this.warningTimer !== null) window.clearTimeout(this.warningTimer);
    this.warningTimer = window.setTimeout(() => {
      this.warning.hidden = true;
      this.warningTimer = null;
    }, 5200);
  }

  private hideWarning(): void {
    if (this.warningTimer !== null) {
      window.clearTimeout(this.warningTimer);
      this.warningTimer = null;
    }
    if (this.mounted) this.warning.hidden = true;
  }

  // -------------------------------------------------------------------------
  // Overlay / state helpers
  // -------------------------------------------------------------------------

  private openOverlay(focusSheet = true): void {
    const wasHidden = this.overlay.hidden;
    this.overlay.hidden = false;
    if (wasHidden && focusSheet) this.focusEl(this.sheet);
  }

  private hideOverlay(): void {
    if (this.mounted) this.overlay.hidden = true;
  }

  private closeOverlay(): void {
    if (this.isActive()) {
      this.abortToIdle(true);
      this.focusEl(this.triggerEl);
      return;
    }
    this.hideOverlay();
    if (this.phase === 'invalid' || this.phase === 'error') this.abortToIdle(true);
    this.focusEl(this.triggerEl);
  }

  /** Clear session/result data, telemetry and timers, invalidating in-flight requests. */
  private resetState(): void {
    this.runId += 1;
    this.cancelTicker();
    this.hideWarning();
    this.sessionToken = '';
    this.item = null;
    this.token = null;
    this.result = null;
    this.site = null;
    this.optionsRevealed = false;
    this.submitLock = false;
    this.autoSubmitted = false;
    this.lastTimerLabel = '';
    this.tel = zeroTelemetry();
    this.lastLeaveAt = -1e9;
    this.setFormValue(null);
  }

  private abortToIdle(emitReset: boolean): void {
    this.resetState();
    this.hideOverlay();
    this.counter.hidden = true;
    this.timerWrap.hidden = true;
    this.timerWrap.classList.remove('is-low', 'is-flash');
    this.body.innerHTML = '';
    this.setPhase('idle');
    if (emitReset) this.dispatch('iqaptcha:reset', {});
  }

  private setPhase(phase: Phase): void {
    this.phase = phase;
    this.setPhaseDatasetOnly();
    this.updateTrigger();
  }

  private setPhaseDatasetOnly(): void {
    let state: string = this.phase;
    if (this.phase === 'done') state = this.result?.passed_threshold ? 'done-pass' : 'done-below';
    if (this.mounted) this.root.dataset.state = state;
  }

  private updateTrigger(): void {
    if (!this.mounted) return;
    let label = 'Start IQaptcha cognitive verification';
    switch (this.phase) {
      case 'idle':
        this.titleEl.textContent = "I'm not a robot";
        this.subEl.textContent = 'Measure IQ to continue';
        break;
      case 'starting':
        this.titleEl.textContent = 'Building your test…';
        this.subEl.textContent = 'Adaptive · 5–7 questions';
        break;
      case 'item':
      case 'submitting':
        this.titleEl.textContent = 'Cognitive test in progress';
        this.subEl.textContent = this.item ? `Question ${this.item.number} of up to ${this.item.max_items}` : 'Measuring…';
        label = 'Reopen the IQaptcha test';
        break;
      case 'done': {
        const r = this.result;
        if (r) {
          const passed = r.passed_threshold;
          const pct = percentileLabel(r.percentile ?? 0);
          this.titleEl.textContent = passed ? `Verified · IQ ${r.iq_score}` : `Test complete · IQ ${r.iq_score}`;
          this.subEl.textContent = passed ? `${pct} · gate met` : `${pct} · below gate`;
          label = 'View your IQaptcha result';
        }
        break;
      }
      case 'invalid':
        this.titleEl.textContent = 'Verification interrupted';
        this.subEl.textContent = 'Click to start a new test';
        label = 'Restart IQaptcha verification';
        break;
      case 'error':
        this.titleEl.textContent = "Couldn't complete verification";
        this.subEl.textContent = 'Click to try again';
        label = 'Retry IQaptcha verification';
        break;
    }
    this.triggerEl.setAttribute('aria-label', label);
  }

  private focusPrimary(): void {
    const primary = this.body.querySelector('.iq-btn--primary') as HTMLElement | null;
    this.focusEl(primary);
  }

  private focusEl(el: HTMLElement | null | undefined): void {
    if (!el) return;
    try {
      el.focus({ preventScroll: true });
    } catch {
      try {
        el.focus();
      } catch {
        /* ignore */
      }
    }
  }

  private announce(text: string): void {
    if (!this.mounted) return;
    this.live.textContent = '';
    this.live.textContent = text;
  }

  private setFormValue(value: string | null): void {
    try {
      this.internals?.setFormValue(value);
    } catch {
      /* ElementInternals may be unavailable (older browsers, some test DOMs) */
    }
  }

  private dispatch(name: string, detail: Record<string, unknown>): void {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  // -------------------------------------------------------------------------
  // HTTP
  // -------------------------------------------------------------------------

  private apiBase(): string {
    const attr = this.getAttribute('api-base');
    const base = (attr && attr.trim()) || DEFAULT_API_BASE;
    return base.replace(/\/+$/, '');
  }

  private async api<T>(path: string, payload: unknown): Promise<T> {
    let res: Response;
    try {
      res = await fetch(`${this.apiBase()}${path}`, {
        method: 'POST',
        mode: 'cors',
        credentials: 'omit',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
    } catch {
      throw new WidgetApiError('network', 'Network request failed.');
    }
    let data: unknown = null;
    try {
      data = await res.json();
    } catch {
      /* non-JSON error body */
    }
    if (!res.ok) {
      const obj = data && typeof data === 'object' ? (data as Record<string, unknown>) : null;
      const code = obj && typeof obj.error === 'string' ? obj.error : `http-${res.status}`;
      const message = obj && typeof obj.message === 'string' ? obj.message : 'The verification service returned an error.';
      throw new WidgetApiError(code, message);
    }
    if (!data || typeof data !== 'object') {
      throw new WidgetApiError('bad-response', 'Unexpected response from the verification service.');
    }
    return data as T;
  }
}
