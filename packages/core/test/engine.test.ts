import { describe, expect, test } from 'bun:test';
import {
  EngineError,
  IQaptchaEngine,
  generatePuzzle,
  type AnswerRequest,
  type AnswerResponse,
  type ClientItem,
  type EngineOptions,
  type SessionStartResponse,
  type SiteConfig,
  type SiteVerifyResponse,
  type TelemetryInput,
} from '../src/index';

const SECRET = 'engine-test-master-secret-0123456789';
const SITES: SiteConfig[] = [
  { siteKey: 'site_open', secretKey: 'secret_open_0123456789', name: 'Open Lab', minIq: 100 },
  { siteKey: 'site_club', secretKey: 'secret_club_0123456789', name: 'The 110 Club', minIq: 110 },
  { siteKey: 'site_genius', secretKey: 'secret_genius_0123456789', name: 'Research Circle', minIq: 130 },
  { siteKey: 'site_titan', secretKey: 'secret_titan_0123456789', name: 'Titan Summit', minIq: 170 },
];

interface Ctx {
  engine: IQaptchaEngine;
  engineOptions: EngineOptions;
  now: number;
  seed: number;
  seedLog: number[];
}

function makeCtx(startSeed = 12345, override: Partial<EngineOptions> = {}): Ctx {
  const ctx = {
    engine: null as unknown as IQaptchaEngine,
    engineOptions: null as unknown as EngineOptions,
    now: 1_800_000_000_000,
    seed: startSeed >>> 0,
    seedLog: [] as number[],
  };
  const options: EngineOptions = {
    secret: SECRET,
    sites: SITES,
    now: () => ctx.now,
    randomSeed: () => {
      ctx.seed = (Math.imul(ctx.seed, 1664525) + 1013904223) >>> 0;
      ctx.seedLog.push(ctx.seed);
      return ctx.seed;
    },
    ...override,
  };
  ctx.engineOptions = options;
  ctx.engine = new IQaptchaEngine(options);
  return ctx;
}

class Session {
  constructor(
    readonly ctx: Ctx,
    public token: string,
    public item: ClientItem,
    public cursor: number,
  ) {}

  puzzle() {
    const seed = this.ctx.seedLog[this.cursor];
    if (seed === undefined) throw new Error(`test harness: no seed logged at cursor ${this.cursor}`);
    return generatePuzzle(this.item.type, this.item.tier, seed);
  }

  async answer(move: { correct?: boolean; index?: number | null; advanceMs?: number; telemetry?: TelemetryInput } = {}): Promise<AnswerResponse> {
    let index: number | null;
    if (move.index !== undefined) index = move.index;
    else if (move.correct === false) index = (this.puzzle().correctIndex + 1) % 4;
    else index = this.puzzle().correctIndex;
    this.ctx.now += move.advanceMs ?? 4000;
    const res = await this.ctx.engine.submitAnswer({
      session_token: this.token,
      item_id: this.item.id,
      answer_index: index,
      telemetry: move.telemetry,
    });
    if (!res.done) {
      this.token = res.session_token;
      this.item = res.item;
      this.cursor += 1;
    }
    return res;
  }
}

async function start(ctx: Ctx, siteKey = 'site_club'): Promise<{ start: SessionStartResponse; session: Session }> {
  ctx.now += 1000;
  const res = await ctx.engine.startSession(siteKey);
  // The last logged seed belongs to the first installed item (the plan seed was logged before it).
  const session = new Session(ctx, res.session_token, res.item, ctx.seedLog.length - 1);
  return { start: res, session };
}

type DoneResponse = Extract<AnswerResponse, { done: true }>;

async function runToDone(
  session: Session,
  move: (n: number, s: Session) => { correct?: boolean; index?: number | null; advanceMs?: number; telemetry?: TelemetryInput } = () => ({ correct: true }),
): Promise<{ final: DoneResponse; items: Array<{ type: string; tier: number; number: number }> }> {
  const items: Array<{ type: string; tier: number; number: number }> = [];
  for (let n = 0; n < 9; n++) {
    items.push({ type: session.item.type, tier: session.item.tier, number: session.item.number });
    const res = await session.answer(move(n, session));
    if (res.done) return { final: res, items };
  }
  throw new Error('session did not finish within 9 items');
}

async function expectEngineError(promise: Promise<unknown>, code: string, status: number): Promise<void> {
  try {
    await promise;
    throw new Error(`expected EngineError ${code}`);
  } catch (err) {
    expect(err).toBeInstanceOf(EngineError);
    expect((err as EngineError).code).toBe(code);
    expect((err as EngineError).status).toBe(status);
  }
}

function telemetry(partial: TelemetryInput): TelemetryInput {
  return { pointer_events: 24, key_events: 0, touch_events: 0, ...partial };
}

describe('IQaptchaEngine — sessions and payload hygiene', () => {
  test('start returns a sealed session and a hardened first item at baseline tier 4', async () => {
    const ctx = makeCtx();
    const { start: res, session } = await start(ctx);

    expect(res.session_id).toMatch(/^ses_[0-9a-f]{24}$/);
    expect(res.session_token.startsWith('iqs1.')).toBe(true);
    expect(res.session_token.split('.').length).toBe(4);
    expect(res.site).toEqual({ site_key: 'site_club', name: 'The 110 Club', min_iq: 110 });
    expect(res.config).toEqual({ min_items: 5, max_items: 7, result_ttl_seconds: 600 });

    const item = res.item;
    expect(item.number).toBe(1);
    expect(item.max_items).toBe(7);
    expect(item.tier).toBe(4);
    expect(item.options.length).toBe(4);
    expect(item.budget_ms).toBeGreaterThan(9000);
    expect(item.stem_svg.startsWith('<svg')).toBe(true);

    // No answer / seed / parameter / rule metadata in the client projection
    const wire = JSON.stringify(item);
    expect(wire).not.toContain('correctIndex');
    expect(wire).not.toContain('"seed"');
    expect(wire).not.toContain('"a":');
    expect(wire).not.toContain('"b":');
    expect(wire).not.toContain('overlay-xor');
    expect(wire).not.toContain('progression');
    expect(item).not.toHaveProperty('correctIndex');
    expect(item).not.toHaveProperty('seed');

    // Session token is opaque: no plaintext site key or state field names
    expect(res.session_token).not.toContain('site_club');
    expect(res.session_token).not.toContain('secret_club');
    const decoded = Buffer.from(res.session_token.split('.')[2] as string, 'base64url').toString('latin1');
    expect(decoded).not.toContain('responses');
    expect(decoded).not.toContain('seed');

    // First item is a memory item at tier 4 in this deterministic seed stream
    expect(session.puzzle().type).toBe('memory');
    expect(session.puzzle().correctIndex).toBeGreaterThanOrEqual(0);
  });

  test('unknown site key is rejected with a 400 EngineError', async () => {
    const ctx = makeCtx();
    await expectEngineError(ctx.engine.startSession('no_such_site'), 'invalid-site-key', 400);
    await expectEngineError(ctx.engine.startSession(''), 'invalid-site-key', 400);
  });

  test('constructor validates secrets, site configs and uniqueness', () => {
    expect(() => new IQaptchaEngine({ secret: 'short', sites: SITES })).toThrow();
    expect(() => new IQaptchaEngine({ secret: SECRET, sites: [] })).toThrow();
    expect(() => new IQaptchaEngine({ secret: SECRET, sites: [SITES[0] as SiteConfig, SITES[0] as SiteConfig] })).toThrow(/duplicate siteKey/);
    expect(() =>
      new IQaptchaEngine({
        secret: SECRET,
        sites: [
          SITES[0] as SiteConfig,
          { siteKey: 'other', secretKey: SITES[0]?.secretKey as string, name: 'X', minIq: 100 },
        ],
      }),
    ).toThrow(/duplicate secretKey/);
    expect(() => new IQaptchaEngine({ secret: SECRET, sites: [{ ...(SITES[0] as SiteConfig), minIq: 99.5 }] })).toThrow();
    expect(() => new IQaptchaEngine({ secret: SECRET, sites: [{ ...(SITES[0] as SiteConfig), minIq: 20 }] })).toThrow();
    expect(() => new IQaptchaEngine({ secret: SECRET, sites: [{ ...(SITES[0] as SiteConfig), secretKey: 'short' }] })).toThrow();
  });
});

describe('IQaptchaEngine — full adaptive flow and siteverify', () => {
  test('all-correct run: sharp adaptive climb, valid token, verified pass at threshold', async () => {
    const ctx = makeCtx();
    const { start: started, session } = await start(ctx, 'site_club');
    expect(started.item.type).toBe('memory');

    const { final, items } = await runToDone(session, (n) => {
      const move: { correct?: boolean; advanceMs?: number } = { correct: true, advanceMs: 4000 };
      return move;
    });

    expect(items.length).toBeGreaterThanOrEqual(5);
    expect(items.length).toBeLessThanOrEqual(7);
    expect(items.map((i) => i.number)).toEqual(items.map((_, i) => i + 1));
    expect(items[0]?.tier).toBe(4);
    // The first four items cover all four puzzle families exactly once.
    expect(new Set(items.slice(0, 4).map((i) => i.type)).size).toBe(4);
    expect(new Set(items.map((i) => i.type)).size).toBe(4);
    // Fast correct answers push difficulty sharply upward.
    expect(Math.max(...items.map((i) => i.tier))).toBeGreaterThanOrEqual(9);
    expect(items[1]?.tier).toBeGreaterThanOrEqual(6);

    const { token, result } = final;
    expect(token.startsWith('iqr1.')).toBe(true);
    expect(result.integrity).toBe('passed');
    expect(result.integrity_flags).toEqual([]);
    expect(result.iq_score).not.toBeNull();
    const iq = result.iq_score as number;
    expect(iq).toBeGreaterThan(140);
    expect(iq).toBeLessThanOrEqual(165);
    expect(result.percentile as number).toBeGreaterThanOrEqual(99);
    expect(result.percentile as number).toBeLessThanOrEqual(99.9);
    expect(result.min_iq).toBe(110);
    expect(result.passed_threshold).toBe(true);
    expect(result.items_administered).toBe(items.length);
    expect(result.duration_ms).toBe(items.length * 4000);

    const ci = result.confidence_interval;
    expect(ci).not.toBeNull();
    expect(ci?.level).toBe(0.95);
    expect(ci?.lower as number).toBeLessThan(iq);
    expect(ci?.upper as number).toBeGreaterThan(iq);
    expect(ci?.margin).toBe(Math.round(1.96 * (ci?.sem as number)));
    expect(ci?.sem as number).toBeGreaterThan(5);
    expect(ci?.sem as number).toBeLessThan(10);

    const subs = result.subscores;
    expect(subs).not.toBeNull();
    for (const key of ['fluid_reasoning', 'spatial_processing', 'working_memory', 'processing_speed'] as const) {
      expect(typeof subs?.[key]).toBe('number');
      expect(subs?.[key] as number).toBeGreaterThanOrEqual(55);
      expect(subs?.[key] as number).toBeLessThanOrEqual(165);
    }
    expect(subs?.fluid_reasoning as number).toBeGreaterThan(120);
    expect(subs?.spatial_processing as number).toBeGreaterThan(120);
    expect(subs?.working_memory as number).toBeGreaterThan(120);
    expect(subs?.processing_speed as number).toBeGreaterThan(100);

    // --- siteverify --------------------------------------------------------
    const club = SITES[1] as SiteConfig;
    // Wrong site secret must not consume the token.
    const wrongSite = await ctx.engine.siteverify({ secret: (SITES[0] as SiteConfig).secretKey, response: token });
    expect(wrongSite.success).toBe(false);
    expect(wrongSite.passed_threshold).toBe(false);
    expect(wrongSite.error_codes).toEqual(['invalid-token']);
    expect(wrongSite.iq_score).toBeNull();

    const verified = await ctx.engine.siteverify({ secret: club.secretKey, response: token });
    expect(verified.success).toBe(true);
    expect(verified.passed_threshold).toBe(true);
    expect(verified.integrity).toBe('passed');
    expect(verified.integrity_flags).toEqual([]);
    expect(verified.error_codes).toEqual([]);
    expect(verified.iq_score).toBe(iq);
    expect(verified.percentile).toBe(result.percentile);
    expect(verified.confidence_interval).toEqual(result.confidence_interval);
    expect(verified.subscores).toEqual(result.subscores);
    expect(verified.min_iq).toBe(110);
    expect(verified.site_key).toBe('site_club');
    expect(verified.site_name).toBe('The 110 Club');
    expect(verified.items_administered).toBe(items.length);
    expect(verified.duration_ms).toBe(result.duration_ms);
    expect(Number.isNaN(Date.parse(verified.challenge_ts as string))).toBe(false);

    // Result tokens are single-use.
    const replay = await ctx.engine.siteverify({ secret: club.secretKey, response: token });
    expect(replay.success).toBe(false);
    expect(replay.passed_threshold).toBe(false);
    expect(replay.error_codes).toEqual(['token-already-used']);
    expect(replay.iq_score).toBeNull();
  });

  test('all-wrong run: valid token, low score, fails the threshold without failing verification', async () => {
    const ctx = makeCtx(555);
    const { session } = await start(ctx, 'site_open');
    const { final, items } = await runToDone(session, () => ({ correct: false, advanceMs: 5000 }));
    const { result, token } = final;

    expect(items.length).toBeGreaterThanOrEqual(5);
    expect(items.length).toBeLessThanOrEqual(7);
    expect(result.integrity).toBe('passed');
    expect(result.integrity_flags).toEqual([]);
    expect(result.iq_score as number).toBeLessThan(85);
    expect(result.passed_threshold).toBe(false);
    expect(result.subscores?.fluid_reasoning as number).toBeLessThan(90);

    const verified = await ctx.engine.siteverify({ secret: (SITES[0] as SiteConfig).secretKey, response: token });
    expect(verified.success).toBe(true);
    expect(verified.passed_threshold).toBe(false);
    expect(verified.integrity).toBe('passed');
    expect(verified.iq_score).toBe(result.iq_score);
    expect(verified.error_codes).toEqual([]);
    expect(verified.min_iq).toBe(100);
  });

  test('stateless verification on another engine instance, and high score below a higher threshold', async () => {
    const ctx = makeCtx(9001);
    const { session } = await start(ctx, 'site_titan');
    const { final } = await runToDone(session, () => ({ correct: true, advanceMs: 4000 }));
    expect(final.result.iq_score as number).toBeGreaterThan(130);
    expect(final.result.passed_threshold).toBe(false); // 170 threshold
    expect(final.result.min_iq).toBe(170);

    // A second engine that shares only the master secret + site registry can verify the token.
    ctx.now += 5000;
    const other = new IQaptchaEngine({
      secret: SECRET,
      sites: SITES,
      now: () => ctx.now,
      randomSeed: ctx.engineOptions.randomSeed,
    });
    const titan = SITES[3] as SiteConfig;
    const verified = await other.siteverify({ secret: titan.secretKey, response: final.token });
    expect(verified.success).toBe(true);
    expect(verified.passed_threshold).toBe(false);
    expect(verified.iq_score).toBe(final.result.iq_score);
    expect(verified.min_iq).toBe(170);
    expect(verified.error_codes).toEqual([]);

    const again = await other.siteverify({ secret: titan.secretKey, response: final.token });
    expect(again.success).toBe(false);
    expect(again.error_codes).toEqual(['token-already-used']);
  });

  test('all-correct run passes a 130 threshold', async () => {
    const ctx = makeCtx(4321);
    const { session } = await start(ctx, 'site_genius');
    const { final } = await runToDone(session, () => ({ correct: true, advanceMs: 4000 }));
    expect(final.result.iq_score as number).toBeGreaterThanOrEqual(130);
    expect(final.result.passed_threshold).toBe(true);
    const verified = await ctx.engine.siteverify({ secret: (SITES[2] as SiteConfig).secretKey, response: final.token });
    expect(verified.success).toBe(true);
    expect(verified.passed_threshold).toBe(true);
  });
});

describe('IQaptchaEngine — integrity and anti-cheat', () => {
  test('a single leave is recorded as a soft flag, not a strike-out; repeated cumulative telemetry does not double-count', async () => {
    const ctx = makeCtx(777);
    const { session } = await start(ctx, 'site_club');
    const { final } = await runToDone(session, (n) => ({
      correct: true,
      advanceMs: 4000,
      telemetry: n <= 1 ? telemetry({ leave_events: 1 }) : undefined,
    }));

    expect(final.result.integrity).toBe('passed');
    expect(final.result.integrity_flags).toEqual(['left_test']);
    expect(final.result.iq_score as number).toBeGreaterThan(140);
    expect(final.result.passed_threshold).toBe(true);

    const verified = await ctx.engine.siteverify({ secret: (SITES[1] as SiteConfig).secretKey, response: final.token });
    expect(verified.success).toBe(true);
    expect(verified.passed_threshold).toBe(true);
    expect(verified.integrity_flags).toEqual(['left_test']);
  });

  test('two leaves invalidate the session immediately and siteverify rejects it', async () => {
    const ctx = makeCtx(778);
    const { session } = await start(ctx, 'site_club');

    const first = await session.answer({ correct: true, telemetry: telemetry({ leave_events: 1 }) });
    expect(first.done).toBe(false);

    const second = await session.answer({ correct: true, telemetry: telemetry({ leave_events: 2 }) });
    expect(second.done).toBe(true);
    if (!second.done) throw new Error('expected done');
    expect(second.result.integrity).toBe('failed');
    expect(second.result.integrity_flags).toEqual(['left_test', 'left_test_multiple']);
    expect(second.result.iq_score).toBeNull();
    expect(second.result.percentile).toBeNull();
    expect(second.result.confidence_interval).toBeNull();
    expect(second.result.subscores).toBeNull();
    expect(second.result.passed_threshold).toBe(false);
    expect(second.result.items_administered).toBe(1); // the first, validly answered item was recorded
    expect(second.token.startsWith('iqr1.')).toBe(true);

    const verified = await ctx.engine.siteverify({ secret: (SITES[1] as SiteConfig).secretKey, response: second.token });
    expect(verified.success).toBe(false);
    expect(verified.passed_threshold).toBe(false);
    expect(verified.integrity).toBe('failed');
    expect(verified.integrity_flags).toEqual(['left_test', 'left_test_multiple']);
    expect(verified.iq_score).toBeNull();
    expect(verified.subscores).toBeNull();
    expect(verified.error_codes).toEqual(['integrity-failed']);
    expect(verified.min_iq).toBe(110);
    expect(verified.items_administered).toBe(1);

    // The failed-result token is still single-use.
    const replay = await ctx.engine.siteverify({ secret: (SITES[1] as SiteConfig).secretKey, response: second.token });
    expect(replay.success).toBe(false);
    expect(replay.error_codes).toEqual(['token-already-used']);
  });

  test('one leave plus one rapid response invalidates as automation-suspected', async () => {
    const ctx = makeCtx(779);
    const { session } = await start(ctx, 'site_club');
    const a = await session.answer({ correct: true, telemetry: telemetry({ leave_events: 1 }) });
    expect(a.done).toBe(false);
    const b = await session.answer({ correct: true, advanceMs: 200 }); // 200 ms < 400 ms human floor
    expect(b.done).toBe(true);
    if (!b.done) throw new Error('expected done');
    expect(b.result.integrity).toBe('failed');
    expect(b.result.integrity_flags).toEqual(['left_test', 'rapid_response', 'automation_suspected']);
    expect(b.result.passed_threshold).toBe(false);

    const verified = await ctx.engine.siteverify({ secret: (SITES[1] as SiteConfig).secretKey, response: b.token });
    expect(verified.success).toBe(false);
    expect(verified.integrity).toBe('failed');
    expect(verified.integrity_flags).toEqual(['left_test', 'rapid_response', 'automation_suspected']);
  });

  test('synthetic input telemetry invalidates on its own', async () => {
    const ctx = makeCtx(780);
    const { session } = await start(ctx, 'site_club');
    const res = await session.answer({ correct: true, telemetry: telemetry({ synthetic_events: 2 }) });
    expect(res.done).toBe(true);
    if (!res.done) throw new Error('expected done');
    expect(res.result.integrity).toBe('failed');
    expect(res.result.integrity_flags).toEqual(['synthetic_input', 'automation_suspected']);
    expect(res.result.iq_score).toBeNull();
    const verified = await ctx.engine.siteverify({ secret: (SITES[1] as SiteConfig).secretKey, response: res.token });
    expect(verified.success).toBe(false);
    expect(verified.error_codes).toEqual(['integrity-failed']);
  });

  test('a single rapid response is a soft flag; later normal responses complete the test', async () => {
    const ctx = makeCtx(781);
    const { session } = await start(ctx, 'site_club');
    const { final } = await runToDone(session, (n) => ({ correct: true, advanceMs: n === 0 ? 150 : 4000 }));
    expect(final.result.integrity).toBe('passed');
    expect(final.result.integrity_flags).toEqual(['rapid_response']);
    expect(final.result.passed_threshold).toBe(true);
    expect(final.result.iq_score as number).toBeGreaterThan(140);
    const verified = await ctx.engine.siteverify({ secret: (SITES[1] as SiteConfig).secretKey, response: final.token });
    expect(verified.success).toBe(true);
    expect(verified.integrity_flags).toEqual(['rapid_response']);
  });

  test('timeouts and late answers are graded incorrect and flagged, without adding strikes', async () => {
    const baselineCtx = makeCtx(782);
    const baseline = await start(baselineCtx, 'site_club');
    const baseRun = await runToDone(baseline.session, () => ({ correct: true, advanceMs: 4000 }));

    // (a) explicit null answer
    const ctxA = makeCtx(782);
    const a = await start(ctxA, 'site_club');
    const runA = await runToDone(a.session, (n) => (n === 0 ? { index: null, advanceMs: 3000 } : { correct: true, advanceMs: 4000 }));
    expect(runA.final.result.integrity).toBe('passed');
    expect(runA.final.result.integrity_flags).toEqual(['timeout']);
    expect(runA.final.result.iq_score as number).toBeLessThan(baseRun.final.result.iq_score as number);
    const verifyA = await ctxA.engine.siteverify({ secret: (SITES[1] as SiteConfig).secretKey, response: runA.final.token });
    expect(verifyA.success).toBe(true);
    expect(verifyA.integrity_flags).toEqual(['timeout']);

    // (b) correct option, but submitted after budget + grace: graded timeout/incorrect
    const ctxB = makeCtx(782);
    const b = await start(ctxB, 'site_club');
    const runB = await runToDone(b.session, (n, s) =>
      n === 0 ? { index: s.puzzle().correctIndex, advanceMs: s.item.budget_ms + 1300 } : { correct: true, advanceMs: 4000 },
    );
    expect(runB.final.result.integrity).toBe('passed');
    expect(runB.final.result.integrity_flags).toEqual(['timeout']);
    expect(runB.final.result.iq_score as number).toBeLessThan(baseRun.final.result.iq_score as number);
    expect(runB.final.result.integrity_flags).not.toContain('rapid_response');
  });

  test('memory items cannot be answered faster than flash + human floor', async () => {
    const ctx = makeCtx(); // first item at tier 4 is memory with flash 1550 ms
    const { session } = await start(ctx, 'site_club');
    expect(session.item.type).toBe('memory');
    expect(session.item.flash_ms).toBe(1550);
    // 1500 ms is still inside/just after the flash: not a plausible human response.
    const res = await session.answer({ correct: true, advanceMs: 1500 });
    expect(res.done).toBe(false); // only one strike so far, test continues
    // Finish normally and confirm the soft rapid flag survived.
    let final: DoneResponse | null = null;
    for (let n = 0; n < 8; n++) {
      const r = await session.answer({ correct: true, advanceMs: 4200 });
      if (r.done) {
        final = r;
        break;
      }
    }
    expect(final).not.toBeNull();
    expect(final?.result.integrity_flags).toEqual(['rapid_response']);
  });
});

describe('IQaptchaEngine — replay, tampering, expiry and validation', () => {
  test('session state tokens are single-use; bad item id and bad answer index do not burn the token', async () => {
    const ctx = makeCtx(901);
    const { session } = await start(ctx, 'site_club');
    const token0 = session.token;
    const item0 = session.item;

    const first = await session.answer({ correct: true, advanceMs: 4000 });
    expect(first.done).toBe(false);
    if (first.done) throw new Error('expected continue');

    // Replaying the first state token is rejected even with matching item id.
    await expectEngineError(
      ctx.engine.submitAnswer({ session_token: token0, item_id: item0.id, answer_index: session.puzzle().correctIndex }),
      'session-already-used',
      409,
    );

    // Right token, stale item id -> invalid-item, nonce untouched.
    await expectEngineError(
      ctx.engine.submitAnswer({ session_token: first.session_token, item_id: item0.id, answer_index: 0 }),
      'invalid-item',
      400,
    );
    // Invalid answer indices -> invalid-answer, nonce untouched.
    for (const bad of [4, -1, 1.5, '0' as unknown as number]) {
      await expectEngineError(
        ctx.engine.submitAnswer({ session_token: first.session_token, item_id: first.item.id, answer_index: bad }),
        'invalid-answer',
        400,
      );
    }
    // The untouched token still works with a valid answer.
    ctx.now += 4000;
    const ok = await ctx.engine.submitAnswer({
      session_token: first.session_token,
      item_id: first.item.id,
      answer_index: session.puzzle().correctIndex,
    });
    expect(ok.done === true || ok.done === false).toBe(true);
  });

  test('tampered and empty session tokens are rejected', async () => {
    const ctx = makeCtx(902);
    const { session } = await start(ctx, 'site_club');
    const parts = session.token.split('.') as [string, string, string, string];
    const flip = (s: string): string => s.slice(0, 6) + (s[6] === 'A' ? 'B' : 'A') + s.slice(7);
    const bad = `${parts[0]}.${parts[1]}.${flip(parts[2])}.${parts[3]}`;
    await expectEngineError(
      ctx.engine.submitAnswer({ session_token: bad, item_id: session.item.id, answer_index: 0 }),
      'invalid-session',
      400,
    );
    await expectEngineError(
      ctx.engine.submitAnswer({ session_token: '', item_id: session.item.id, answer_index: 0 }),
      'invalid-session',
      400,
    );
    await expectEngineError(
      ctx.engine.submitAnswer({} as unknown as AnswerRequest),
      'invalid-session',
      400,
    );
  });

  test('session expires after 15 minutes', async () => {
    const ctx = makeCtx(903);
    const { session } = await start(ctx, 'site_club');
    ctx.now += 15 * 60 * 1000 + 1;
    await expectEngineError(
      ctx.engine.submitAnswer({
        session_token: session.token,
        item_id: session.item.id,
        answer_index: session.puzzle().correctIndex,
      }),
      'session-expired',
      410,
    );
  });

  test('result token expires after 10 minutes and tampering is detected without consuming the real token', async () => {
    const ctx = makeCtx(904);
    const { session } = await start(ctx, 'site_club');
    const { final } = await runToDone(session, () => ({ correct: true, advanceMs: 4000 }));
    const clubSecret = (SITES[1] as SiteConfig).secretKey;

    // Tamper with the readable payload: raise IQ to the maximum. The MAC no longer matches.
    const parts = final.token.split('.') as [string, string, string];
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as Record<string, unknown>;
    payload.iq_score = 165;
    payload.integrity_flags = [];
    const forged = `${parts[0]}.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.${parts[2]}`;
    const forgedVerify = await ctx.engine.siteverify({ secret: clubSecret, response: forged });
    expect(forgedVerify.success).toBe(false);
    expect(forgedVerify.error_codes).toEqual(['invalid-token']);

    // Malformed payload with valid MAC length is also rejected.
    const garbage = await ctx.engine.siteverify({ secret: clubSecret, response: 'iqr1.bm90LWpzb24.c2ln' });
    expect(garbage.success).toBe(false);
    expect(garbage.error_codes).toEqual(['invalid-token']);

    // The genuine token was not consumed by the forged attempts and still verifies if not expired.
    ctx.now += 10 * 60 * 1000 + 1;
    const expired = await ctx.engine.siteverify({ secret: clubSecret, response: final.token });
    expect(expired.success).toBe(false);
    expect(expired.passed_threshold).toBe(false);
    expect(expired.error_codes).toEqual(['token-expired']);
    expect(expired.iq_score).toBeNull();
    expect(expired.min_iq).toBe(110);
    expect(expired.site_key).toBe('site_club');
  });

  test('siteverify rejects missing fields, unknown secrets and garbage responses', async () => {
    const ctx = makeCtx(905);
    const missingSecret = await ctx.engine.siteverify({});
    expect(missingSecret.success).toBe(false);
    expect(missingSecret.error_codes).toEqual(['missing-input-secret']);
    expect(missingSecret.min_iq).toBeNull();

    const missingResponse = await ctx.engine.siteverify({ secret: (SITES[0] as SiteConfig).secretKey });
    expect(missingResponse.success).toBe(false);
    expect(missingResponse.passed_threshold).toBe(false);
    expect(missingResponse.error_codes).toEqual(['missing-input-response']);

    const wrongSecret = await ctx.engine.siteverify({ secret: 'totally-wrong-secret-value', response: 'iqr1.abc.def' });
    expect(wrongSecret.success).toBe(false);
    expect(wrongSecret.error_codes).toEqual(['invalid-input-secret']);
    expect(wrongSecret.min_iq).toBeNull();

    const garbage = await ctx.engine.siteverify({ secret: (SITES[0] as SiteConfig).secretKey, response: 'not-a-token' });
    expect(garbage.success).toBe(false);
    expect(garbage.error_codes).toEqual(['invalid-token']);
    expect(garbage.iq_score).toBeNull();
    expect(garbage.percentile).toBeNull();
    expect(garbage.confidence_interval).toBeNull();
    expect(garbage.subscores).toBeNull();
    expect(garbage.integrity).toBe('unknown');
    expect(garbage.passed_threshold).toBe(false);
  });

  test('non-string and malformed siteverify inputs are handled without throwing', async () => {
    const ctx = makeCtx(906);
    const res = await ctx.engine.siteverify({ secret: 12345 as unknown as string, response: {} as unknown as string });
    expect(res.success).toBe(false);
    expect(res.error_codes).toEqual(['missing-input-secret']);
  });
});

// Type-level sanity check that documented exported response types stay usable.
type _Check = [SiteVerifyResponse, SessionStartResponse, DoneResponse];
