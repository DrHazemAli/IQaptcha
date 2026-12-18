import {
  emptyFamilyCounts,
  evaluateStop,
  selectNextItem,
  type FamilyCounts,
  type PreviousOutcome,
} from '../domain/adaptive';
import {
  FAST_FRACTION,
  MAX_ITEMS,
  MAX_STRIKES,
  MIN_HUMAN_MS,
  MIN_ITEMS,
  RESULT_TTL_SECONDS,
  SESSION_TTL_SECONDS,
  TIMEOUT_GRACE_MS,
  getBudgetMs,
  memoryFlashMs,
} from '../domain/constants';
import { addFlag, sortFlags, type IntegrityFlag, type IntegrityStatus } from '../domain/integrity';
import { itemParameters } from '../domain/params';
import { generatePuzzle } from '../domain/puzzles/registry';
import { PUZZLE_TYPES, type PuzzleType } from '../domain/puzzles/types';
import { makeRng } from '../domain/puzzles/rng';
import { computeScore, type ConfidenceInterval, type ScoreResult, type ScoredResponse, type Subscores } from '../domain/scoring';
import { clampNumber, roundTo } from '../domain/stats';
import { randomHex, randomUint32, timingSafeEqualString } from '../infrastructure/crypto';
import { MemoryReplayStore, type ReplayStore } from '../infrastructure/replay';
import {
  TokenError,
  openSessionToken,
  sealSessionToken,
  signResultToken,
  verifyResultToken,
} from '../infrastructure/tokens';
import type {
  AnswerRequest,
  AnswerResponse,
  ClientItem,
  SessionStartResponse,
  SiteConfig,
  SiteVerifyResponse,
  TelemetryInput,
  WidgetResult,
} from './protocol';

/** Application-level error with an HTTP-oriented status and stable machine code. */
export class EngineError extends Error {
  readonly code: string;
  readonly status: number;
  constructor(code: string, status: number, message?: string) {
    super(message ?? code);
    this.name = 'EngineError';
    this.code = code;
    this.status = status;
  }
}

interface SessionResponse extends ScoredResponse {
  tier: number;
}

export interface CurrentItem {
  id: string;
  number: number;
  type: PuzzleType;
  tier: number;
  seed: number;
  a: number;
  b: number;
  issuedAt: number;
  budgetMs: number;
  flashMs?: number;
}

interface TelemetrySnapshot {
  leaveEvents: number;
  syntheticEvents: number;
  pointerEvents: number;
  keyEvents: number;
  touchEvents: number;
}

/** Sealed state carried by the opaque session token. */
export interface SessionState {
  v: 1;
  sid: string;
  siteKey: string;
  iat: number;
  exp: number;
  nonce: string;
  plan: PuzzleType[];
  counts: FamilyCounts;
  responses: SessionResponse[];
  previous: PreviousOutcome | null;
  current: CurrentItem | null;
  strikes: number;
  flags: IntegrityFlag[];
  leaveEvents: number;
  syntheticEvents: number;
  rapidCount: number;
  lastTelemetry: TelemetrySnapshot;
  seq: number;
  status: 'active' | 'done';
}

export interface ResultTokenPayload {
  v: 1;
  typ: 'iqaptcha.result';
  jti: string;
  iat: number;
  exp: number;
  site_key: string;
  integrity: IntegrityStatus;
  integrity_flags: IntegrityFlag[];
  iq_score: number | null;
  percentile: number | null;
  confidence_interval: ConfidenceInterval | null;
  subscores: Subscores | null;
  theta: number | null;
  sem_theta: number | null;
  items_administered: number;
  duration_ms: number;
  challenge_ts: string;
}

export interface EngineOptions {
  /** Master HMAC/AES secret; at least 16 characters. Shared by all server instances so tokens verify anywhere. */
  secret: string;
  /** Registered sites (site key, secret key, display name, minimum IQ). */
  sites: readonly SiteConfig[];
  /** Single-use nonce store. Defaults to an in-memory store bound to `now`. Use Redis/KV in multi-instance deployments. */
  replay?: ReplayStore;
  /** Injectable clock (epoch ms). */
  now?: () => number;
  /** Injectable 32-bit item seed source. */
  randomSeed?: () => number;
  /** Injectable opaque id generator. */
  randomId?: (bytes?: number) => string;
}

function zeroTelemetry(): TelemetrySnapshot {
  return { leaveEvents: 0, syntheticEvents: 0, pointerEvents: 0, keyEvents: 0, touchEvents: 0 };
}

function counter(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return clampNumber(Math.floor(value), 0, 1_000_000);
}

function sanitizeTelemetry(input: TelemetryInput | undefined): TelemetrySnapshot {
  return {
    leaveEvents: counter(input?.leave_events),
    syntheticEvents: counter(input?.synthetic_events),
    pointerEvents: counter(input?.pointer_events),
    keyEvents: counter(input?.key_events),
    touchEvents: counter(input?.touch_events),
  };
}

function isSiteConfig(site: unknown): site is SiteConfig {
  if (!site || typeof site !== 'object') return false;
  const s = site as Record<string, unknown>;
  return (
    typeof s.siteKey === 'string' &&
    s.siteKey.length >= 2 &&
    typeof s.secretKey === 'string' &&
    s.secretKey.length >= 8 &&
    typeof s.name === 'string' &&
    s.name.length >= 1 &&
    typeof s.minIq === 'number' &&
    Number.isInteger(s.minIq) &&
    s.minIq >= 40 &&
    s.minIq <= 180
  );
}

/**
 * Framework-agnostic IQaptcha use-case engine:
 *   startSession  → signed/opaque adaptive session + first item
 *   submitAnswer  → grade + IRT update + next item or signed result token
 *   siteverify    → validate a result token for a host backend
 */
export class IQaptchaEngine {
  private readonly secret: string;
  private readonly sites: readonly SiteConfig[];
  private readonly replay: ReplayStore;
  private readonly now: () => number;
  private readonly randomSeed: () => number;
  private readonly randomId: (bytes?: number) => string;

  constructor(options: EngineOptions) {
    if (!options || typeof options.secret !== 'string' || options.secret.length < 16) {
      throw new Error('IQaptchaEngine: secret must be a string of at least 16 characters');
    }
    if (!Array.isArray(options.sites) || options.sites.length === 0) {
      throw new Error('IQaptchaEngine: at least one site must be configured');
    }
    const siteKeys = new Set<string>();
    const secretKeys = new Set<string>();
    for (const site of options.sites) {
      if (!isSiteConfig(site)) {
        throw new Error('IQaptchaEngine: invalid site config (need siteKey, secretKey ≥ 8 chars, name, integer minIq 40..180)');
      }
      if (siteKeys.has(site.siteKey)) throw new Error(`IQaptchaEngine: duplicate siteKey ${site.siteKey}`);
      if (secretKeys.has(site.secretKey)) throw new Error('IQaptchaEngine: duplicate secretKey');
      siteKeys.add(site.siteKey);
      secretKeys.add(site.secretKey);
    }
    this.secret = options.secret;
    this.sites = [...options.sites];
    this.now = options.now ?? (() => Date.now());
    this.randomSeed = options.randomSeed ?? randomUint32;
    this.randomId = options.randomId ?? ((bytes = 16) => randomHex(bytes));
    this.replay = options.replay ?? new MemoryReplayStore({ now: this.now });
  }

  private siteByKey(siteKey: string): SiteConfig | undefined {
    return this.sites.find((s) => s.siteKey === siteKey);
  }

  private siteBySecret(secret: string): SiteConfig | undefined {
    let match: SiteConfig | undefined;
    for (const site of this.sites) {
      // Evaluate every candidate so lookup time does not depend on match position.
      if (timingSafeEqualString(site.secretKey, secret)) match = site;
    }
    return match;
  }

  /** Register the next item in the sealed state (increments family count and rotates the state nonce). */
  private installItem(state: SessionState, type: PuzzleType, tier: number, issuedAt: number): void {
    const seed = this.randomSeed() >>> 0;
    const { a, b } = itemParameters(type, tier, seed);
    const number = state.seq + 1;
    const item: CurrentItem = {
      id: `itm_${number}_${this.randomId(6)}`,
      number,
      type,
      tier,
      seed,
      a,
      b,
      issuedAt,
      budgetMs: getBudgetMs(type, tier),
    };
    if (type === 'memory') item.flashMs = memoryFlashMs(tier);
    state.current = item;
    state.seq = number;
    state.counts[type] += 1;
    state.nonce = this.randomId(16);
  }

  private clientItem(item: CurrentItem): ClientItem {
    const puzzle = generatePuzzle(item.type, item.tier, item.seed);
    const payload: ClientItem = {
      id: item.id,
      type: item.type,
      tier: item.tier,
      number: item.number,
      max_items: MAX_ITEMS,
      budget_ms: item.budgetMs,
      instruction: puzzle.instruction,
      stem_svg: puzzle.stemSvg,
      options: puzzle.optionSvgs,
    };
    if (item.flashMs !== undefined) payload.flash_ms = item.flashMs;
    return payload;
  }

  private async sealState(state: SessionState): Promise<string> {
    return sealSessionToken(state, this.secret);
  }

  // -------------------------------------------------------------------------
  // POST /session/start
  // -------------------------------------------------------------------------

  async startSession(siteKey: string): Promise<SessionStartResponse> {
    const site = this.siteByKey(siteKey);
    if (!site) throw new EngineError('invalid-site-key', 400, 'Unknown site_key.');
    const now = this.now();
    const planSeed = this.randomSeed() >>> 0;
    const plan = makeRng(planSeed).shuffle(PUZZLE_TYPES);
    const state: SessionState = {
      v: 1,
      sid: `ses_${this.randomId(12)}`,
      siteKey: site.siteKey,
      iat: now,
      exp: now + SESSION_TTL_SECONDS * 1000,
      nonce: this.randomId(16),
      plan,
      counts: emptyFamilyCounts(),
      responses: [],
      previous: null,
      current: null,
      strikes: 0,
      flags: [],
      leaveEvents: 0,
      syntheticEvents: 0,
      rapidCount: 0,
      lastTelemetry: zeroTelemetry(),
      seq: 0,
      status: 'active',
    };
    const pick = selectNextItem({ responses: [], familyCounts: state.counts, familyPlan: state.plan });
    this.installItem(state, pick.type, pick.tier, now);
    const current = state.current as CurrentItem;
    const sessionToken = await this.sealState(state);
    return {
      session_id: state.sid,
      session_token: sessionToken,
      site: { site_key: site.siteKey, name: site.name, min_iq: site.minIq },
      config: { min_items: MIN_ITEMS, max_items: MAX_ITEMS, result_ttl_seconds: RESULT_TTL_SECONDS },
      item: this.clientItem(current),
    };
  }

  // -------------------------------------------------------------------------
  // POST /session/next
  // -------------------------------------------------------------------------

  async submitAnswer(req: AnswerRequest): Promise<AnswerResponse> {
    const now = this.now();
    if (!req || typeof req.session_token !== 'string') {
      throw new EngineError('invalid-session', 400, 'Missing session token.');
    }
    let state: SessionState;
    try {
      state = await openSessionToken<SessionState>(req.session_token, this.secret, now);
    } catch (err) {
      if (err instanceof TokenError) {
        if (err.code === 'expired') throw new EngineError('session-expired', 410, 'This session has expired. Start a new test.');
        throw new EngineError('invalid-session', 400, 'Invalid session token.');
      }
      throw err;
    }
    if (!state || state.v !== 1 || state.status !== 'active' || !state.current) {
      throw new EngineError('session-already-used', 409, 'This session has already been completed.');
    }
    if (state.exp <= now) throw new EngineError('session-expired', 410, 'This session has expired. Start a new test.');
    const site = this.siteByKey(state.siteKey);
    if (!site) throw new EngineError('invalid-session', 400, 'Session references an unknown site.');
    if (req.item_id !== state.current.id) {
      throw new EngineError('invalid-item', 400, 'The submitted item is not the active item for this session.');
    }
    const answer = req.answer_index;
    if (answer !== null && !(typeof answer === 'number' && Number.isInteger(answer) && answer >= 0 && answer <= 3)) {
      throw new EngineError('invalid-answer', 400, 'answer_index must be an integer 0..3 or null.');
    }

    // Single use: consuming the state nonce prevents replaying a previous state token.
    const fresh = await this.replay.consume(`session:${state.nonce}`, state.exp + 5000);
    if (!fresh) throw new EngineError('session-already-used', 409, 'This session step was already submitted.');

    const current = state.current;
    const flags = state.flags;
    const elapsedMs = Math.max(0, now - current.issuedAt);

    // --- telemetry deltas (cumulative widget counters) ---------------------
    const tel = sanitizeTelemetry(req.telemetry);
    const prevTel = state.lastTelemetry;
    const leaveDelta = clampNumber(tel.leaveEvents - prevTel.leaveEvents, 0, 5);
    const synthDelta = clampNumber(tel.syntheticEvents - prevTel.syntheticEvents, 0, 5);
    state.lastTelemetry = {
      leaveEvents: Math.max(prevTel.leaveEvents, tel.leaveEvents),
      syntheticEvents: Math.max(prevTel.syntheticEvents, tel.syntheticEvents),
      pointerEvents: Math.max(prevTel.pointerEvents, tel.pointerEvents),
      keyEvents: Math.max(prevTel.keyEvents, tel.keyEvents),
      touchEvents: Math.max(prevTel.touchEvents, tel.touchEvents),
    };

    let strikes = state.strikes;
    if (leaveDelta > 0) {
      strikes += leaveDelta;
      state.leaveEvents += leaveDelta;
      addFlag(flags, 'left_test');
    }
    if (synthDelta > 0) {
      strikes += synthDelta;
      state.syntheticEvents += synthDelta;
      addFlag(flags, 'synthetic_input');
    }

    // --- grading (server-measured latency only) ----------------------------
    const timedOut = answer === null || elapsedMs > current.budgetMs + TIMEOUT_GRACE_MS;
    const minHumanMs = (current.type === 'memory' ? (current.flashMs ?? memoryFlashMs(current.tier)) : 0) + MIN_HUMAN_MS;
    const rapid = !timedOut && elapsedMs < minHumanMs;
    if (rapid) {
      strikes += 1;
      state.rapidCount += 1;
      addFlag(flags, 'rapid_response');
    }

    let correct = false;
    if (timedOut) {
      addFlag(flags, 'timeout');
    } else {
      const puzzle = generatePuzzle(current.type, current.tier, current.seed);
      correct = answer === puzzle.correctIndex;
    }
    const fast = correct && elapsedMs <= FAST_FRACTION * current.budgetMs;
    state.strikes = strikes;

    // --- integrity invalidation at 2 strikes --------------------------------
    if (strikes >= MAX_STRIKES) {
      if (state.rapidCount + state.syntheticEvents > 0) addFlag(flags, 'automation_suspected');
      if (state.leaveEvents >= MAX_STRIKES) addFlag(flags, 'left_test_multiple');
      return this.finalize(state, site, now, 'failed', flags);
    }

    // --- record response, stop or continue ----------------------------------
    state.responses.push({
      type: current.type,
      tier: current.tier,
      a: current.a,
      b: current.b,
      correct,
      elapsedMs,
      budgetMs: current.budgetMs,
    });
    state.previous = { correct, fast };

    const decision = evaluateStop(state.responses);
    if (decision.stop) {
      return this.finalize(state, site, now, 'passed', flags);
    }

    const pick = selectNextItem({
      responses: state.responses,
      previous: state.previous,
      familyCounts: state.counts,
      familyPlan: state.plan,
    });
    this.installItem(state, pick.type, pick.tier, now);
    const nextItem = state.current as CurrentItem;
    const sessionToken = await this.sealState(state);
    return {
      done: false,
      session_token: sessionToken,
      item: this.clientItem(nextItem),
      progress: { answered: state.responses.length, max_items: MAX_ITEMS },
    };
  }

  // -------------------------------------------------------------------------
  // Finalisation & result token
  // -------------------------------------------------------------------------

  private async finalize(
    state: SessionState,
    site: SiteConfig,
    now: number,
    integrity: IntegrityStatus,
    flags: readonly IntegrityFlag[],
  ): Promise<AnswerResponse> {
    state.status = 'done';
    const cleanFlags = sortFlags([...new Set(flags)]);
    const durationMs = Math.max(0, now - state.iat);
    const score: ScoreResult | null = integrity === 'passed' ? computeScore(state.responses) : null;
    const passed = score !== null && score.iq_score >= site.minIq;

    const result: WidgetResult = {
      integrity,
      integrity_flags: cleanFlags,
      iq_score: score?.iq_score ?? null,
      percentile: score?.percentile ?? null,
      confidence_interval: score?.confidence_interval ?? null,
      subscores: score?.subscores ?? null,
      min_iq: site.minIq,
      passed_threshold: passed,
      items_administered: state.responses.length,
      duration_ms: durationMs,
    };

    const iat = now;
    const payload: ResultTokenPayload = {
      v: 1,
      typ: 'iqaptcha.result',
      jti: this.randomId(16),
      iat,
      exp: iat + RESULT_TTL_SECONDS * 1000,
      site_key: state.siteKey,
      integrity,
      integrity_flags: cleanFlags,
      iq_score: score?.iq_score ?? null,
      percentile: score?.percentile ?? null,
      confidence_interval: score?.confidence_interval ?? null,
      subscores: score?.subscores ?? null,
      theta: score ? roundTo(score.theta, 4) : null,
      sem_theta: score ? roundTo(score.sem_theta, 4) : null,
      items_administered: state.responses.length,
      duration_ms: durationMs,
      challenge_ts: new Date(now).toISOString(),
    };
    const token = await signResultToken(payload, this.secret);
    return { done: true, token, result };
  }

  // -------------------------------------------------------------------------
  // POST /siteverify
  // -------------------------------------------------------------------------

  private verifyFailure(errorCodes: string[], site?: SiteConfig): SiteVerifyResponse {
    return {
      success: false,
      passed_threshold: false,
      iq_score: null,
      percentile: null,
      confidence_interval: null,
      subscores: null,
      integrity: 'unknown',
      integrity_flags: [],
      min_iq: site?.minIq ?? null,
      site_key: site?.siteKey ?? null,
      site_name: site?.name ?? null,
      challenge_ts: null,
      items_administered: null,
      duration_ms: null,
      error_codes: errorCodes,
    };
  }

  async siteverify(input: { secret?: unknown; response?: unknown }): Promise<SiteVerifyResponse> {
    const secret = typeof input?.secret === 'string' ? input.secret : '';
    const response = typeof input?.response === 'string' ? input.response.trim() : '';
    if (!secret) return this.verifyFailure(['missing-input-secret']);
    if (!response) return this.verifyFailure(['missing-input-response']);

    const site = this.siteBySecret(secret);
    if (!site) return this.verifyFailure(['invalid-input-secret']);

    const now = this.now();
    let payload: ResultTokenPayload;
    try {
      payload = await verifyResultToken<ResultTokenPayload>(response, this.secret, now);
    } catch (err) {
      if (err instanceof TokenError && err.code === 'expired') return this.verifyFailure(['token-expired'], site);
      return this.verifyFailure(['invalid-token'], site);
    }

    if (
      !payload ||
      payload.v !== 1 ||
      payload.typ !== 'iqaptcha.result' ||
      typeof payload.jti !== 'string' ||
      payload.site_key !== site.siteKey
    ) {
      return this.verifyFailure(['invalid-token'], site);
    }

    const fresh = await this.replay.consume(`result:${payload.jti}`, payload.exp + 5000);
    if (!fresh) return this.verifyFailure(['token-already-used'], site);

    const flags = Array.isArray(payload.integrity_flags) ? payload.integrity_flags : [];
    const base: SiteVerifyResponse = {
      success: false,
      passed_threshold: false,
      iq_score: null,
      percentile: null,
      confidence_interval: null,
      subscores: null,
      integrity: payload.integrity === 'failed' ? 'failed' : 'unknown',
      integrity_flags: flags,
      min_iq: site.minIq,
      site_key: site.siteKey,
      site_name: site.name,
      challenge_ts: typeof payload.challenge_ts === 'string' ? payload.challenge_ts : null,
      items_administered: typeof payload.items_administered === 'number' ? payload.items_administered : null,
      duration_ms: typeof payload.duration_ms === 'number' ? payload.duration_ms : null,
      error_codes: ['integrity-failed'],
    };

    if (payload.integrity !== 'passed') return base;

    const validScore =
      typeof payload.iq_score === 'number' &&
      typeof payload.percentile === 'number' &&
      payload.confidence_interval !== null &&
      typeof payload.confidence_interval === 'object' &&
      payload.subscores !== null &&
      typeof payload.subscores === 'object';
    if (!validScore || payload.iq_score === null) return base;

    return {
      ...base,
      success: true,
      passed_threshold: payload.iq_score >= site.minIq,
      iq_score: payload.iq_score,
      percentile: payload.percentile,
      confidence_interval: payload.confidence_interval,
      subscores: payload.subscores,
      integrity: 'passed',
      error_codes: [],
    };
  }
}
