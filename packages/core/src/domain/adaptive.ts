import {
  FAST_FRACTION,
  JUMP_DOWN,
  JUMP_FAST,
  JUMP_UP,
  MAX_ITEMS,
  MIN_ITEMS,
  STOP_SD_AFTER_5,
  STOP_SD_AFTER_6,
  TIER_B,
  getBudgetMs,
} from './constants';
import { estimatePosterior, probability2pl, type ResponseRecord } from './irt';
import { itemParameters } from './params';
import { PUZZLE_TYPES, type PuzzleType } from './puzzles/types';
import type { Rng } from './puzzles/rng';
import { clampNumber } from './stats';

export type FamilyCounts = Record<PuzzleType, number>;

export function emptyFamilyCounts(): FamilyCounts {
  return { matrix: 0, rotation: 0, series: 0, memory: 0 };
}

/** Starting tier = 4 (b = 0, IQ 100). */
export const START_TIER = 4;

export interface PreviousOutcome {
  correct: boolean;
  fast: boolean;
}

export interface SelectionInput {
  responses: readonly ResponseRecord[];
  /** Outcome of the most recently graded response (undefined for the first item). */
  previous?: PreviousOutcome;
  familyCounts: FamilyCounts;
  /** Random permutation of all four families used for content balancing. */
  familyPlan: readonly PuzzleType[];
}

export interface SelectionResult {
  type: PuzzleType;
  tier: number;
  target: number;
  theta: number;
  sd: number;
}

/** Tier (1..10) whose nominal difficulty b_t is closest to the target. */
export function tierForTarget(targetB: number): number {
  const first = TIER_B[0] as number;
  const last = TIER_B[TIER_B.length - 1] as number;
  const target = clampNumber(targetB, first, last);
  let best = 0;
  let bestDist = Infinity;
  for (let i = 0; i < TIER_B.length; i++) {
    const d = Math.abs((TIER_B[i] as number) - target);
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  return best + 1;
}

/**
 * Content balancing: each family once in the first four items (session permutation),
 * then the least-used family with ties broken by the same permutation.
 */
export function chooseFamily(administered: number, counts: FamilyCounts, plan: readonly PuzzleType[]): PuzzleType {
  if (plan.length !== PUZZLE_TYPES.length || new Set(plan).size !== PUZZLE_TYPES.length) {
    throw new Error('familyPlan must be a permutation of all four families');
  }
  if (administered < plan.length) return plan[administered] as PuzzleType;
  let best = plan[0] as PuzzleType;
  let bestCount = counts[best];
  for (const t of plan) {
    if (counts[t] < bestCount) {
      best = t;
      bestCount = counts[t];
    }
  }
  return best;
}

/**
 * Adaptive target: sharp step up after a correct (especially fast) answer,
 * firm step down after an incorrect answer. Tier is chosen nearest to the target.
 */
export function adaptiveTarget(theta: number, previous: PreviousOutcome): number {
  if (previous.correct) return theta + (previous.fast ? JUMP_FAST : JUMP_UP);
  return theta - JUMP_DOWN;
}

export function selectNextItem(input: SelectionInput): SelectionResult {
  const est = estimatePosterior(input.responses);
  const n = input.responses.length;
  let target: number;
  if (n === 0 || !input.previous) {
    target = 0; // theta = 0 -> tier 4 (b = 0)
  } else {
    target = adaptiveTarget(est.theta, input.previous);
  }
  const firstB = TIER_B[0] as number;
  const lastB = TIER_B[TIER_B.length - 1] as number;
  target = clampNumber(target, firstB, lastB);
  const tier = tierForTarget(target);
  const type = chooseFamily(n, input.familyCounts, input.familyPlan);
  return { type, tier, target, theta: est.theta, sd: est.sd };
}

export interface StopDecision {
  stop: boolean;
  theta: number;
  sd: number;
}

/** Stop after 5–6 items when the posterior is already precise enough; hard stop at 7. */
export function evaluateStop(responses: readonly ResponseRecord[]): StopDecision {
  const est = estimatePosterior(responses);
  const n = responses.length;
  if (n >= MAX_ITEMS) return { stop: true, theta: est.theta, sd: est.sd };
  if (n < MIN_ITEMS) return { stop: false, theta: est.theta, sd: est.sd };
  if (n === 5 && est.sd <= STOP_SD_AFTER_5) return { stop: true, theta: est.theta, sd: est.sd };
  if (n === 6 && est.sd <= STOP_SD_AFTER_6) return { stop: true, theta: est.theta, sd: est.sd };
  return { stop: false, theta: est.theta, sd: est.sd };
}

// ---------------------------------------------------------------------------
// Monte Carlo simulator (used by the validation tests; mirrors the live loop)
// ---------------------------------------------------------------------------

export interface SimulatedSession {
  trueTheta: number;
  responses: Array<Required<Pick<ResponseRecord, 'a' | 'b' | 'correct' | 'type' | 'elapsedMs' | 'budgetMs'>>>;
  theta: number;
  sd: number;
  iq: number;
  n: number;
  families: PuzzleType[];
  tiers: number[];
}

export interface SimulationOptions {
  /** Probability that a simulated examinee is in the "fast" half of their time budget. */
  fastProbability?: number;
}

/**
 * Simulate one full adaptive session for a known true ability.
 * Correctness is sampled from the same 2PL model used by the estimator; latencies are
 * sampled as a fraction of the item budget (fast half vs slow half with equal probability).
 */
export function simulateAdaptiveSession(trueTheta: number, rng: Rng, options: SimulationOptions = {}): SimulatedSession {
  const plan = rng.shuffle(PUZZLE_TYPES);
  const counts = emptyFamilyCounts();
  const responses: SimulatedSession['responses'] = [];
  const families: PuzzleType[] = [];
  const tiers: number[] = [];
  let previous: PreviousOutcome | undefined;
  const fastProbability = options.fastProbability ?? 0.5;

  for (let guard = 0; guard < MAX_ITEMS + 1; guard++) {
    const pick = selectNextItem({ responses, previous, familyCounts: counts, familyPlan: plan });
    const seed = Math.floor(rng.next() * 0xffffffff) >>> 0;
    const { a, b } = itemParameters(pick.type, pick.tier, seed);
    const correct = rng.next() < probability2pl(trueTheta, a, b);
    const budgetMs = getBudgetMs(pick.type, pick.tier);
    const fastDraw = rng.next() < fastProbability;
    const ratio = fastDraw ? rng.range(0.12, FAST_FRACTION - 0.02) : rng.range(FAST_FRACTION + 0.02, 0.94);
    const elapsedMs = Math.round(ratio * budgetMs);
    const fast = correct && elapsedMs <= FAST_FRACTION * budgetMs;

    responses.push({ a, b, correct, type: pick.type, elapsedMs, budgetMs });
    families.push(pick.type);
    tiers.push(pick.tier);
    counts[pick.type] += 1;
    previous = { correct, fast };

    if (evaluateStop(responses).stop) break;
  }

  const fin = estimatePosterior(responses);
  return {
    trueTheta,
    responses,
    theta: fin.theta,
    sd: fin.sd,
    iq: clampNumber(Math.round(100 + 15 * fin.theta), 55, 165),
    n: responses.length,
    families,
    tiers,
  };
}

/** Helper for tests: draw a standard normal via Box–Muller. */
export function drawStandardNormal(rng: Rng): number {
  const u1 = Math.max(rng.next(), 1e-12);
  const u2 = rng.next();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}
