import { afterEach, describe, expect, test } from 'bun:test';
import { SAMPLE_SVG, setupDom, sleep, waitFor } from './dom';

const win = setupDom();
const { IQCaptchaElement: WidgetElCtor } = await import('../src/index');
type WidgetEl = InstanceType<typeof WidgetElCtor>;

type AnyRecord = Record<string, any>;

interface ApiCall {
  url: string;
  path: string;
  body: AnyRecord;
}

type Reply = { status?: number; body?: unknown };
type Handler = (body: AnyRecord, call: ApiCall) => Reply | Promise<Reply>;

/** Mock fetch with separate start/next handlers and a call log. */
function mockApi(start: Handler, next: Handler): ApiCall[] {
  const calls: ApiCall[] = [];
  globalThis.fetch = (async (url: unknown, init?: RequestInit) => {
    const href = String(url);
    const path = new URL(href).pathname;
    const body = JSON.parse(String(init?.body ?? '{}')) as AnyRecord;
    const call: ApiCall = { url: href, path, body };
    calls.push(call);
    const handler = path.endsWith('/session/start') ? start : path.endsWith('/session/next') ? next : null;
    if (!handler) throw new Error(`unexpected fetch ${href}`);
    const reply = await handler(body, call);
    return new Response(JSON.stringify(reply.body ?? {}), {
      status: reply.status ?? 200,
      headers: { 'content-type': 'application/json' },
    });
  }) as typeof fetch;
  return calls;
}

function makeWidget(attrs: Record<string, string> = {}): WidgetEl {
  const el = document.createElement('iq-captcha') as WidgetEl;
  const finalAttrs: Record<string, string> = {
    'site-key': 'test_site',
    'api-base': 'https://api.test',
    theme: 'light',
    ...attrs,
  };
  for (const [k, v] of Object.entries(finalAttrs)) {
    if (v !== '') el.setAttribute(k, v);
  }
  document.body.appendChild(el);
  return el;
}

const $ = <T extends Element = HTMLElement>(el: WidgetEl, selector: string): T => {
  const found = el.shadowRoot?.querySelector(selector) ?? null;
  if (!found) throw new Error(`missing ${selector}`);
  return found as T;
};
const maybe = <T extends Element = HTMLElement>(el: WidgetEl, selector: string): T | null =>
  (el.shadowRoot?.querySelector(selector) as T | null) ?? null;
const options = (el: WidgetEl): HTMLButtonElement[] =>
  Array.from(el.shadowRoot?.querySelectorAll('.iq-opt') ?? []) as HTMLButtonElement[];
const overlayHidden = (el: WidgetEl): boolean => ($(el, '.iq-overlay') as HTMLElement).hidden;
const triggerState = (el: WidgetEl): string => $(el, '.iq-root').dataset.state ?? '';

function clickTrigger(el: WidgetEl): void {
  $(el, '.iq-trigger').click();
}
function pressKey(key: string): void {
  win.dispatchEvent(new win.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
}
function fireBlur(): void {
  win.dispatchEvent(new win.Event('blur'));
}
function captureEvents(target: EventTarget, names: string[]): Array<{ type: string; detail: AnyRecord }> {
  const events: Array<{ type: string; detail: AnyRecord }> = [];
  for (const name of names) {
    target.addEventListener(name, (event) => {
      events.push({ type: name, detail: (event as CustomEvent).detail as AnyRecord });
    });
  }
  return events;
}

function matrixItem(number: number, over: AnyRecord = {}): AnyRecord {
  return {
    id: `itm_${number}`,
    type: 'matrix',
    tier: 4,
    number,
    max_items: 7,
    budget_ms: 5000,
    instruction: 'Which tile completes the pattern?',
    stem_svg: SAMPLE_SVG,
    options: [SAMPLE_SVG, SAMPLE_SVG, SAMPLE_SVG, SAMPLE_SVG],
    ...over,
  };
}

function memoryItem(number: number, over: AnyRecord = {}): AnyRecord {
  return {
    id: `itm_${number}`,
    type: 'memory',
    tier: 5,
    number,
    max_items: 7,
    budget_ms: 1600,
    flash_ms: 150,
    instruction: 'Memorize the lit cells. Then choose the grid after it is rotated 180°.',
    stem_svg: SAMPLE_SVG,
    options: [SAMPLE_SVG, SAMPLE_SVG, SAMPLE_SVG, SAMPLE_SVG],
    ...over,
  };
}

function started(site: AnyRecord = { site_key: 'test_site', name: 'Test Club', min_iq: 110 }, item: AnyRecord = matrixItem(1), n = 1): AnyRecord {
  return {
    session_id: `ses_${n}`,
    session_token: `iqs1.start${n}`,
    site,
    config: { min_items: 5, max_items: 7, result_ttl_seconds: 600 },
    item,
    ...{},
  };
}

function passedResult(over: AnyRecord = {}): AnyRecord {
  return {
    integrity: 'passed',
    integrity_flags: [],
    iq_score: 121,
    percentile: 91.9,
    confidence_interval: { level: 0.95, lower: 106, upper: 136, margin: 15, sem: 7.6 },
    subscores: { fluid_reasoning: 124, spatial_processing: 119, working_memory: 112, processing_speed: 128 },
    min_iq: 110,
    passed_threshold: true,
    items_administered: 6,
    duration_ms: 41000,
    ...over,
  };
}

function failedResult(over: AnyRecord = {}): AnyRecord {
  return {
    integrity: 'failed',
    integrity_flags: ['left_test', 'left_test_multiple'],
    iq_score: null,
    percentile: null,
    confidence_interval: null,
    subscores: null,
    min_iq: 110,
    passed_threshold: false,
    items_administered: 1,
    duration_ms: 5200,
    ...over,
  };
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('trigger and success flow', () => {
  test('completes a test through mouse + keyboard, emits success, fills the response, and shows the IQ result', async () => {
    let nextCount = 0;
    const calls = mockApi(
      () => ({ body: started() }),
      () => {
        nextCount += 1;
        if (nextCount === 1) {
          return {
            body: {
              done: false,
              session_token: 'iqs1.next1',
              item: matrixItem(2, { type: 'rotation', tier: 7, instruction: 'Which figure is the same shape rotated?' }),
              progress: { answered: 1, max_items: 7 },
            },
          };
        }
        return { body: { done: true, token: 'iqr1.token-abc', result: passedResult() } };
      },
    );

    const host = document.createElement('div');
    document.body.appendChild(host);
    expect(document.createElement('iq-captcha')).toBeInstanceOf(WidgetElCtor);
    const el = makeWidget();
    host.appendChild(el);
    const bubbled = captureEvents(host, ['iqaptcha:start', 'iqaptcha:success', 'iqaptcha:fail']);
    const local = captureEvents(el, ['iqaptcha:reset', 'iqaptcha:success']);

    expect(triggerState(el)).toBe('idle');
    expect($(el, '.iq-title').textContent).toBe("I'm not a robot");
    expect($(el, '.iq-sub').textContent).toBe('Measure IQ to continue');
    expect(overlayHidden(el)).toBe(true);

    clickTrigger(el);
    await waitFor(() => options(el).length === 4, 2000, 'first item options');

    expect(overlayHidden(el)).toBe(false);
    expect(triggerState(el)).toBe('item');
    expect(calls.length).toBe(1);
    expect(calls[0]?.url).toBe('https://api.test/api/v1/session/start');
    expect(calls[0]?.body).toEqual({ site_key: 'test_site' });

    // Item presentation
    expect($(el, '.iq-counter').textContent).toBe('Question 1 of up to 7');
    expect($(el, '.iq-instruction').textContent).toBe('Which tile completes the pattern?');
    expect($(el, '.iq-type-chip').textContent).toBe('Pattern matrix');
    expect($(el, '.iq-canvas .iq-canvas-svg svg')).toBeTruthy();
    expect($(el, '.iq-hint').hidden).toBe(false);
    expect(options(el).length).toBe(4);
    expect(options(el)[0]?.getAttribute('aria-label')).toBe('Option 1 of 4');
    expect(options(el)[3]?.getAttribute('aria-label')).toBe('Option 4 of 4');
    expect($(el, '.iq-timer').hidden).toBe(false);
    expect($(el, '.iq-timer-text').textContent).toMatch(/^\d(\.\d)?s$/);

    // Select option 3 with the mouse.
    options(el)[2]?.click();
    // Immediate selection feedback (before the network resolves).
    expect(options(el)[2]?.disabled).toBe(true);
    expect(options(el)[2]?.classList.contains('is-selected')).toBe(true);
    expect(options(el)[0]?.classList.contains('is-dim')).toBe(true);

    await waitFor(() => options(el).length === 4 && $(el, '.iq-counter').textContent === 'Question 2 of up to 7', 2000, 'second item');
    expect(calls.length).toBe(2);
    const firstAnswer = calls[1] as ApiCall;
    expect(firstAnswer.url).toBe('https://api.test/api/v1/session/next');
    expect(firstAnswer.body.session_token).toBe('iqs1.start1');
    expect(firstAnswer.body.item_id).toBe('itm_1');
    expect(firstAnswer.body.answer_index).toBe(2);
    expect(typeof firstAnswer.body.response_time_ms).toBe('number');
    expect(firstAnswer.body.response_time_ms).toBeGreaterThanOrEqual(0);
    expect(firstAnswer.body.telemetry).toMatchObject({ leave_events: 0 });
    expect(firstAnswer.body.telemetry.synthetic_events).toBeGreaterThanOrEqual(1); // programmatic click in happy-dom

    // Second item: a tier-7 rotation is labelled "Cube rotation"; keyboard shortcut 3 selects option 3.
    expect($(el, '.iq-instruction').textContent).toBe('Which figure is the same shape rotated?');
    expect($(el, '.iq-type-chip').textContent).toBe('Cube rotation');
    expect(options(el).some((o) => o.classList.contains('is-selected'))).toBe(false);
    pressKey('3');

    await waitFor(() => maybe(el, '.iq-result') !== null, 2000, 'result view');
    expect(calls.length).toBe(3);
    const secondAnswer = calls[2] as ApiCall;
    expect(secondAnswer.body.session_token).toBe('iqs1.next1');
    expect(secondAnswer.body.item_id).toBe('itm_2');
    expect(secondAnswer.body.answer_index).toBe(2);
    expect(secondAnswer.body.telemetry.synthetic_events).toBeGreaterThanOrEqual(2);

    // Success events bubbled out of the shadow root; token is stored as the form response.
    expect(local.filter((e) => e.type === 'iqaptcha:success').length).toBe(1);
    expect(bubbled.map((e) => e.type)).toEqual(['iqaptcha:start', 'iqaptcha:success']);
    expect(bubbled[0]?.detail).toEqual({ siteKey: 'test_site', sessionId: 'ses_1' });
    expect(bubbled[1]?.detail.token).toBe('iqr1.token-abc');
    expect(bubbled[1]?.detail.result.iq_score).toBe(121);
    expect(bubbled.some((e) => e.type === 'iqaptcha:fail')).toBe(false);
    expect(el.getResponse()).toBe('iqr1.token-abc');
    expect(el.responseToken).toBe('iqr1.token-abc');

    // Compact trigger badge
    expect(triggerState(el)).toBe('done-pass');
    expect($(el, '.iq-title').textContent).toBe('Verified · IQ 121');
    expect($(el, '.iq-sub').textContent).toBe('92nd percentile · gate met');
    expect($(el, '.iq-trigger').getAttribute('aria-label')).toBe('View your IQaptcha result');

    // Result sheet content
    expect($(el, '.iq-score-num').textContent).toBe('121');
    expect($(el, '.iq-score-unit').textContent).toBe('IQ');
    const summary = $(el, '.iq-score-sub').textContent ?? '';
    expect(summary).toContain('92nd percentile');
    expect(summary).toContain('95% CI 106–136 (±15)');
    expect($(el, '.iq-verdict--pass').textContent).toContain('Test Club access granted');
    expect($(el, '.iq-verdict--pass').textContent).toContain('IQ 110+ threshold');
    expect($(el, '.iq-bell svg')).toBeTruthy();
    const subVals = (Array.from(el.shadowRoot?.querySelectorAll('.iq-sub-val') ?? []) as Element[]).map((n) => n.textContent);
    expect(subVals).toEqual(['124', '119', '112', '128']);
    const subLabels = (Array.from(el.shadowRoot?.querySelectorAll('.iq-sub-label') ?? []) as Element[]).map((n) => n.textContent);
    expect(subLabels).toEqual(['Fluid', 'Spatial', 'Memory', 'Speed']);
    expect($(el, '.iq-result .iq-btn--primary').textContent).toBe('Continue');
    expect($(el, '.iq-fineprint').textContent).toContain('Not a clinical IQ test');
    expect($(el, '.iq-result').textContent).not.toContain('rapid');

    // Continue collapses the overlay but keeps the verified state.
    $(el, '.iq-result .iq-btn--primary').click();
    expect(overlayHidden(el)).toBe(true);
    expect(triggerState(el)).toBe('done-pass');
    expect(el.getResponse()).toBe('iqr1.token-abc');
    expect(calls.length).toBe(3);

    // Clicking the completed trigger re-opens the stored result without a network call.
    clickTrigger(el);
    await waitFor(() => !overlayHidden(el) && maybe(el, '.iq-result') !== null, 500, 'reopened result');
    expect(calls.length).toBe(3);
    expect($(el, '.iq-score-num').textContent).toBe('121');
    pressKey('Escape');
    expect(overlayHidden(el)).toBe(true);
    expect(triggerState(el)).toBe('done-pass');

    // reset() clears token, form value and badge.
    el.reset();
    expect(overlayHidden(el)).toBe(true);
    expect(triggerState(el)).toBe('idle');
    expect(el.getResponse()).toBeNull();
    expect($(el, '.iq-title').textContent).toBe("I'm not a robot");
    expect(local.some((e) => e.type === 'iqaptcha:reset')).toBe(true);
  });
});

describe('below-threshold result and retry', () => {
  test('emits a valid token, shows the below-threshold state, and retries with a fresh session', async () => {
    let startCount = 0;
    const calls = mockApi(
      () => {
        startCount += 1;
        return { body: started(undefined, matrixItem(1, { id: `itm_${startCount}` }), startCount) };
      },
      () => ({
        body: {
          done: true,
          token: 'iqr1.below-token',
          result: passedResult({
            iq_score: 102,
            percentile: 55.0,
            confidence_interval: { level: 0.95, lower: 86, upper: 118, margin: 16, sem: 8.2 },
            subscores: { fluid_reasoning: 104, spatial_processing: 101, working_memory: 96, processing_speed: 110 },
            passed_threshold: false,
            items_administered: 7,
          }),
        },
      }),
    );

    const el = makeWidget();
    const events = captureEvents(el, ['iqaptcha:success', 'iqaptcha:reset']);
    clickTrigger(el);
    await waitFor(() => options(el).length === 4, 2000, 'first item');
    options(el)[0]?.click();
    await waitFor(() => maybe(el, '.iq-result') !== null, 2000, 'below result');

    expect(events.filter((e) => e.type === 'iqaptcha:success').length).toBe(1);
    expect(events[0]?.detail.token).toBe('iqr1.below-token');
    expect(el.getResponse()).toBe('iqr1.below-token');
    expect(triggerState(el)).toBe('done-below');
    expect($(el, '.iq-title').textContent).toBe('Test complete · IQ 102');
    expect($(el, '.iq-sub').textContent).toBe('55th percentile · below gate');

    expect($(el, '.iq-score-num').textContent).toBe('102');
    expect($(el, '.iq-score-sub').textContent).toContain('95% CI 86–118 (±16)');
    expect($(el, '.iq-verdict--below').textContent).toContain('Below the IQ 110 threshold');
    expect($(el, '.iq-verdict--below').textContent).toContain('You scored IQ 102');
    expect(maybe(el, '.iq-verdict--pass')).toBeNull();
    const buttons = Array.from(el.shadowRoot?.querySelectorAll('.iq-result .iq-btn') ?? []) as HTMLElement[];
    expect(buttons.map((b) => b.textContent)).toEqual(['Try again', 'Done']);

    // Secondary "Done" closes the sheet without discarding the verified (below-threshold) result.
    buttons[1]?.click();
    expect(overlayHidden(el)).toBe(true);
    expect(triggerState(el)).toBe('done-below');
    expect(el.getResponse()).toBe('iqr1.below-token');

    // Reopen and choose "Try again": a fresh session starts and the old response is cleared.
    clickTrigger(el);
    await waitFor(() => !overlayHidden(el) && maybe(el, '.iq-result') !== null, 500, 'reopened below result');
    ($(el, '.iq-result .iq-btn--primary') as HTMLElement).click();
    await waitFor(() => calls.filter((c) => c.path === '/api/v1/session/start').length === 2, 1500, 'second start');
    await waitFor(() => options(el).length === 4 && $(el, '.iq-counter').textContent === 'Question 1 of up to 7', 1500, 'new session item');
    expect(el.getResponse()).toBeNull();
    expect(triggerState(el)).toBe('item');
    expect(calls[calls.length - 1]?.path).toBe('/api/v1/session/start');
    expect(maybe(el, '.iq-result')).toBeNull();

    // Escape abandons the in-progress retry and resets to idle.
    pressKey('Escape');
    expect(overlayHidden(el)).toBe(true);
    expect(triggerState(el)).toBe('idle');
    expect(el.getResponse()).toBeNull();
    expect(events.some((e) => e.type === 'iqaptcha:reset')).toBe(true);
    expect(startCount).toBe(2);
  });
});

describe('memory flash items', () => {
  test('withholds option nodes during the flash, then reveals them and hides the pattern', async () => {
    let nextCount = 0;
    const calls = mockApi(
      () => ({ body: started(undefined, memoryItem(1)) }),
      () => {
        nextCount += 1;
        return {
          body: {
            done: false,
            session_token: 'iqs1.after-memory',
            item: matrixItem(2, { type: 'series', instruction: 'What comes next in the sequence?' }),
            progress: { answered: 1, max_items: 7 },
          },
        };
      },
    );

    const el = makeWidget();
    clickTrigger(el);
    await waitFor(() => maybe(el, '.iq-flash-badge') !== null, 2000, 'flash item');

    // During the flash: no option buttons exist in the DOM at all.
    expect(options(el).length).toBe(0);
    expect(($(el, '.iq-options') as HTMLElement).hidden).toBe(true);
    expect(($(el, '.iq-hint') as HTMLElement).hidden).toBe(true);
    expect(($(el, '.iq-canvas') as HTMLElement).hidden).toBe(false);
    expect(($(el, '.iq-memory-hidden') as HTMLElement).hidden).toBe(true);
    expect($(el, '.iq-flash-badge').textContent).toContain('Memorize');
    expect($(el, '.iq-instruction').textContent).toContain('rotated 180°');
    expect($(el, '.iq-type-chip').textContent).toBe('Memory flash');
    expect($(el, '.iq-timer').classList.contains('is-flash')).toBe(true);

    // After the flash, options replace the stimulus.
    await waitFor(() => options(el).length === 4, 1500, 'revealed options');
    expect(($(el, '.iq-canvas') as HTMLElement).hidden).toBe(true);
    expect(($(el, '.iq-memory-hidden') as HTMLElement).hidden).toBe(false);
    expect(($(el, '.iq-memory-hidden') as HTMLElement).textContent).toContain('Pattern hidden');
    expect(($(el, '.iq-options') as HTMLElement).hidden).toBe(false);
    expect($(el, '.iq-timer').classList.contains('is-flash')).toBe(false);

    options(el)[1]?.click();
    await waitFor(() => nextCount === 1, 1500, 'memory answer submitted');
    expect(calls.length).toBe(2);
    const answer = calls[1] as ApiCall;
    expect(answer.body.answer_index).toBe(1);
    expect(answer.body.item_id).toBe('itm_1');
    expect(answer.body.response_time_ms).toBeGreaterThanOrEqual(140);
    await waitFor(() => $(el, '.iq-counter').textContent === 'Question 2 of up to 7', 1500, 'next item');
    expect($(el, '.iq-type-chip').textContent).toBe('Sequence');
    pressKey('Escape');
    expect(triggerState(el)).toBe('idle');
  });
});

describe('server-enforced timing', () => {
  test('auto-submits a null answer exactly once when the item timer reaches zero', async () => {
    let nextCount = 0;
    const calls = mockApi(
      () => ({ body: started(undefined, matrixItem(1, { budget_ms: 180 })) }),
      () => {
        nextCount += 1;
        if (nextCount === 1) {
          return {
            body: {
              done: false,
              session_token: 'iqs1.after-timeout',
              item: matrixItem(2, { budget_ms: 5000 }),
              progress: { answered: 1, max_items: 7 },
            },
          };
        }
        return { body: { done: true, token: 'iqr1.timeout', result: failedResult({ integrity_flags: ['timeout'] }) } };
      },
    );

    const el = makeWidget();
    clickTrigger(el);
    await waitFor(() => options(el).length === 4, 2000, 'short-budget item');
    // Do not answer; wait for the widget's local countdown to expire.
    await waitFor(() => calls.length === 2, 2000, 'timeout submission');
    expect(calls[1]?.body.answer_index).toBeNull();
    expect(calls[1]?.body.item_id).toBe('itm_1');
    expect(calls[1]?.body.response_time_ms).toBeGreaterThanOrEqual(170);

    await waitFor(() => $(el, '.iq-counter').textContent === 'Question 2 of up to 7', 1500, 'next item after timeout');
    expect(options(el).length).toBe(4);
    expect(maybe(el, '.iq-opt.is-selected')).toBeNull();

    // No duplicate submissions after the next item is running.
    await sleep(220);
    expect(calls.length).toBe(2);
    expect(nextCount).toBe(1);
    pressKey('Escape');
    expect(overlayHidden(el)).toBe(true);
  });

  test('keyboard shortcuts ignore modifier keys, non-answer keys, and the pre-reveal flash window', async () => {
    let nextCount = 0;
    const calls = mockApi(
      () => ({ body: started(undefined, memoryItem(1, { flash_ms: 110, budget_ms: 1400 })) }),
      () => {
        nextCount += 1;
        return { body: { done: false, session_token: 'iqs1.next', item: matrixItem(2), progress: { answered: 1, max_items: 7 } } };
      },
    );
    const el = makeWidget();
    clickTrigger(el);
    await waitFor(() => maybe(el, '.iq-flash-badge') !== null, 1500, 'flash');
    // Keys during the flash are ignored.
    pressKey('1');
    pressKey('2');
    expect(calls.length).toBe(1);
    await waitFor(() => options(el).length === 4, 1500, 'revealed');
    // Modifiers and unrelated keys are ignored.
    win.dispatchEvent(new win.KeyboardEvent('keydown', { key: '1', ctrlKey: true, bubbles: true }));
    pressKey('x');
    pressKey('Enter');
    await sleep(30);
    expect(calls.length).toBe(1);
    // Numpad-style digit works.
    pressKey('4');
    await waitFor(() => callCount(calls) === 2, 1500, 'digit answer');
    expect(calls[1]?.body.answer_index).toBe(3);
    pressKey('Escape');
  });
});

function callCount(calls: ApiCall[]): number {
  return calls.length;
}

describe('focus loss / anti-cheat', () => {
  test('first leave shows a warning and is reported; second leave invalidates immediately', async () => {
    let startCount = 0;
    let nullSeen = false;
    const calls = mockApi(
      () => {
        startCount += 1;
        return { body: started(undefined, matrixItem(1, { id: `itm_${startCount}` }), startCount) };
      },
      (body) => {
        if (body.answer_index === null) {
          nullSeen = true;
          return { body: { done: true, token: 'iqr1.failed', result: failedResult() } };
        }
        return {
          body: { done: false, session_token: 'iqs1.next', item: matrixItem(2), progress: { answered: 1, max_items: 7 } },
        };
      },
    );

    const el = makeWidget();
    const events = captureEvents(el, ['iqaptcha:warning', 'iqaptcha:success', 'iqaptcha:fail', 'iqaptcha:reset']);
    clickTrigger(el);
    await waitFor(() => options(el).length === 4, 2000, 'item');

    // First leave: warning only, test continues.
    fireBlur();
    await waitFor(() => !($(el, '.iq-warning') as HTMLElement).hidden, 500, 'warning toast');
    expect($(el, '.iq-warning').textContent).toContain('Stay on this test');
    expect(overlayHidden(el)).toBe(false);
    expect(options(el).length).toBe(4);
    expect(calls.length).toBe(1);
    const warnings = events.filter((e) => e.type === 'iqaptcha:warning');
    expect(warnings.length).toBe(1);
    expect(warnings[0]?.detail).toEqual({ type: 'left_test', count: 1 });

    // A blur within the dedupe window is ignored.
    await sleep(120);
    fireBlur();
    await sleep(30);
    expect(events.filter((e) => e.type === 'iqaptcha:warning').length).toBe(1);

    // Second distinct leave (> 700 ms later): immediate abort submission with null answer.
    await sleep(700);
    fireBlur();
    await waitFor(() => nullSeen, 1500, 'invalidation submission');
    expect(calls.length).toBe(2);
    expect(calls[1]?.body.answer_index).toBeNull();
    expect(calls[1]?.body.telemetry.leave_events).toBe(2);

    await waitFor(() => maybe(el, '.iq-message') !== null, 1500, 'invalid screen');
    expect($(el, '.iq-message h3').textContent).toContain("We couldn't verify this attempt");
    expect($(el, '.iq-message p').textContent).toContain('left the test more than once');
    expect($(el, '.iq-message .iq-btn--primary').textContent).toBe('Start a new test');
    const chips = (Array.from(el.shadowRoot?.querySelectorAll('.iq-flag') ?? []) as Element[]).map((n) => n.textContent);
    expect(chips).toEqual(['left test', 'left test ×2']);
    expect(triggerState(el)).toBe('invalid');
    expect($(el, '.iq-title').textContent).toBe('Verification interrupted');
    expect(el.getResponse()).toBeNull();

    const failEvents = events.filter((e) => e.type === 'iqaptcha:fail');
    expect(failEvents.length).toBe(1);
    expect(failEvents[0]?.detail.result.integrity).toBe('failed');
    expect(failEvents[0]?.detail.result.passed_threshold).toBe(false);
    expect(failEvents[0]?.detail.token).toBeNull();
    expect(events.some((e) => e.type === 'iqaptcha:success')).toBe(false);

    // "Start a new test" launches a fresh session with reset telemetry.
    ($(el, '.iq-message .iq-btn--primary') as HTMLElement).click();
    await waitFor(() => calls.filter((c) => c.path === '/api/v1/session/start').length === 2, 1500, 'restart call');
    await waitFor(() => options(el).length === 4 && $(el, '.iq-counter').textContent === 'Question 1 of up to 7', 1500, 'restarted item');
    expect(triggerState(el)).toBe('item');
    expect($(el, '.iq-warning').hidden).toBe(true);
    pressKey('Escape');
    expect(triggerState(el)).toBe('idle');
    expect(startCount).toBe(2);
  });

  test('Escape and the close button abandon an active test without issuing a token', async () => {
    const calls = mockApi(
      () => ({ body: started() }),
      () => ({ body: { done: false, session_token: 'iqs1.next', item: matrixItem(2), progress: { answered: 1, max_items: 7 } } }),
    );
    const el = makeWidget();
    const events = captureEvents(el, ['iqaptcha:reset', 'iqaptcha:success']);
    clickTrigger(el);
    await waitFor(() => options(el).length === 4, 2000, 'item');
    pressKey('Escape');
    expect(overlayHidden(el)).toBe(true);
    expect(triggerState(el)).toBe('idle');
    expect(el.getResponse()).toBeNull();
    expect(events.filter((e) => e.type === 'iqaptcha:reset').length).toBe(1);

    // Close button path
    clickTrigger(el);
    await waitFor(() => !overlayHidden(el) && options(el).length === 4, 2000, 'second item');
    ($(el, '.iq-close') as HTMLElement).click();
    expect(overlayHidden(el)).toBe(true);
    expect(triggerState(el)).toBe('idle');
    expect(events.filter((e) => e.type === 'iqaptcha:reset').length).toBe(2);
    expect(events.some((e) => e.type === 'iqaptcha:success')).toBe(false);
    expect(calls.length).toBe(2);
  });

  test('changing site-key mid-test aborts, hides the overlay and ignores the late response', async () => {
    const pending: { release?: () => void } = {};
    const calls = mockApi(
      () => ({ body: started() }),
      () =>
        new Promise<Reply>((resolve) => {
          pending.release = () =>
            resolve({ body: { done: false, session_token: 'iqs1.late', item: matrixItem(2), progress: { answered: 1, max_items: 7 } } });
        }),
    );
    const el = makeWidget();
    clickTrigger(el);
    await waitFor(() => options(el).length === 4, 2000, 'item');
    options(el)[0]?.click();
    await waitFor(() => pending.release !== undefined, 1500, 'next request in flight');
    el.setAttribute('site-key', 'another_site');
    expect(overlayHidden(el)).toBe(true);
    expect(triggerState(el)).toBe('idle');
    expect($(el, '.iq-body').innerHTML).toBe('');
    pending.release?.();
    await sleep(40);
    // The stale in-flight answer must not resurrect the old test.
    expect(overlayHidden(el)).toBe(true);
    expect(triggerState(el)).toBe('idle');
    expect(calls.length).toBe(2);
  });
});

describe('errors and configuration', () => {
  test('network failure shows a retryable error; a later invalid-session response is also handled', async () => {
    let startCount = 0;
    let nextCount = 0;
    const calls = mockApi(
      () => {
        startCount += 1;
        if (startCount === 1) throw new Error('offline');
        return { body: started() };
      },
      () => {
        nextCount += 1;
        return { status: 400, body: { error: 'invalid-session', message: 'Invalid session token.' } };
      },
    );
    const el = makeWidget();
    const events = captureEvents(el, ['iqaptcha:error', 'iqaptcha:reset']);
    clickTrigger(el);
    await waitFor(() => maybe(el, '.iq-message') !== null, 1500, 'network error screen');
    expect($(el, '.iq-message h3').textContent).toBe('Connection lost');
    expect($(el, '.iq-message p').textContent).toContain("couldn't reach the IQaptcha service");
    expect($(el, '.iq-message .iq-btn--primary').textContent).toBe('Try again');
    expect(triggerState(el)).toBe('error');
    expect(events[0]).toEqual({
      type: 'iqaptcha:error',
      detail: { code: 'network', message: "We couldn't reach the IQaptcha service. Check your connection and try again." },
    });

    // Retry succeeds; then the next answer gets a 400 invalid-session.
    ($(el, '.iq-message .iq-btn--primary') as HTMLElement).click();
    await waitFor(() => options(el).length === 4, 2000, 'retry item');
    expect(triggerState(el)).toBe('item');
    expect(calls.filter((c) => c.path === '/api/v1/session/start').length).toBe(2);
    options(el)[1]?.click();
    await waitFor(() => events.filter((e) => e.type === 'iqaptcha:error').length === 2, 1500, 'session error');
    expect(events[1]?.detail).toEqual({
      code: 'invalid-session',
      message: 'Your test session timed out. Start a new test to continue.',
    });
    expect($(el, '.iq-message h3').textContent).toBe('Session expired');
    expect($(el, '.iq-message p').textContent).toContain('test session timed out');
    expect($(el, '.iq-message .iq-btn--primary').textContent).toBe('Try again');
    expect(triggerState(el)).toBe('error');
    expect(el.getResponse()).toBeNull();
    expect(nextCount).toBe(1);

    // Closing an error state resets to idle.
    ($(el, '.iq-close') as HTMLElement).click();
    expect(overlayHidden(el)).toBe(true);
    expect(triggerState(el)).toBe('idle');
    expect(events.some((e) => e.type === 'iqaptcha:reset')).toBe(true);
  });

  test('unknown site key shows a non-retryable configuration error', async () => {
    mockApi(
      () => ({ status: 400, body: { error: 'invalid-site-key', message: 'Unknown site_key.' } }),
      () => ({ body: {} }),
    );
    const el = makeWidget({ 'site-key': 'bad_key' });
    const events = captureEvents(el, ['iqaptcha:error']);
    clickTrigger(el);
    await waitFor(() => maybe(el, '.iq-message') !== null, 1500, 'config error');
    expect($(el, '.iq-message h3').textContent).toBe('Widget configuration issue');
    expect($(el, '.iq-message p').textContent).toBe('Unknown site_key.');
    expect(maybe(el, '.iq-message .iq-btn')).toBeNull();
    expect(triggerState(el)).toBe('error');
    expect(events[0]).toEqual({ type: 'iqaptcha:error', detail: { code: 'invalid-site-key', message: 'Unknown site_key.' } });
    pressKey('Escape');
    expect(triggerState(el)).toBe('idle');
    expect(overlayHidden(el)).toBe(true);
  });

  test('missing site-key is reported locally without a network request', async () => {
    const calls = mockApi(
      () => ({ body: started() }),
      () => ({ body: {} }),
    );
    const el = document.createElement('iq-captcha') as WidgetEl;
    el.setAttribute('api-base', 'https://api.test');
    document.body.appendChild(el);
    const events = captureEvents(el, ['iqaptcha:error']);
    clickTrigger(el);
    await waitFor(() => maybe(el, '.iq-message') !== null, 1000, 'missing key error');
    expect(calls.length).toBe(0);
    expect($(el, '.iq-message h3').textContent).toBe('Widget configuration issue');
    expect($(el, '.iq-message p').textContent).toContain('site-key');
    expect(maybe(el, '.iq-message .iq-btn')).toBeNull();
    expect(triggerState(el)).toBe('error');
    expect(events[0]?.detail.code).toBe('missing-site-key');
    pressKey('Escape');
    expect(triggerState(el)).toBe('idle');
  });

  test('api-base is normalised (trailing slashes) and defaults to the script origin / localhost', async () => {
    const calls = mockApi(
      () => ({ body: started() }),
      () => ({ body: {} }),
    );
    const el = makeWidget({ 'api-base': 'https://api.test///' });
    clickTrigger(el);
    await waitFor(() => options(el).length === 4, 1500, 'item');
    expect(calls[0]?.url).toBe('https://api.test/api/v1/session/start');
    pressKey('Escape');
    el.setAttribute('api-base', '');
    // Removing the attribute falls back to the detected default (happy-dom has no currentScript -> localhost).
    clickTrigger(el);
    await waitFor(() => calls.length === 2, 1500, 'fallback call');
    expect(calls[1]?.url).toBe('http://localhost:8787/api/v1/session/start');
    pressKey('Escape');
    // The widget never leaks the site secret or uses the siteverify endpoint (that is backend-only).
    expect(calls.every((c) => !c.path.includes('siteverify'))).toBe(true);
  });
});
