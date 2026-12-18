import { PRIOR_SD } from './constants';
import type { PuzzleType } from './puzzles/types';

// ---------------------------------------------------------------------------
// 2PL model
// ---------------------------------------------------------------------------

/** Numerically stable logistic function. */
export function logistic(x: number): number {
  if (x >= 0) {
    const e = Math.exp(-x);
    return 1 / (1 + e);
  }
  const e = Math.exp(x);
  return e / (1 + e);
}

/** P(correct | theta) under the 2-parameter logistic model. */
export function probability2pl(theta: number, a: number, b: number): number {
  return logistic(a * (theta - b));
}

/** Fisher information I_i(theta) = a^2 P (1 - P). Peaks at theta = b with a^2 / 4. */
export function itemInformation(theta: number, a: number, b: number): number {
  const p = probability2pl(theta, a, b);
  return a * a * p * (1 - p);
}

function softplus(x: number): number {
  // log(1 + exp(x)) without overflow
  if (x > 35) return x;
  if (x < -35) return Math.exp(x);
  return Math.log1p(Math.exp(x));
}

/** log P(correct) for the 2PL model, stable at extreme theta. */
export function logProbability2pl(theta: number, a: number, b: number): number {
  return -softplus(-a * (theta - b));
}

/** log (1 - P(correct)) for the 2PL model, stable at extreme theta. */
export function logComplement2pl(theta: number, a: number, b: number): number {
  return -softplus(a * (theta - b));
}

// ---------------------------------------------------------------------------
// EAP estimation over a fixed quadrature grid
// ---------------------------------------------------------------------------

export const THETA_MIN = -5;
export const THETA_MAX = 5;
export const THETA_STEP = 0.05;

/** 201 quadrature points from -5 to +5. */
export const THETA_GRID: readonly number[] = Array.from(
  { length: Math.round((THETA_MAX - THETA_MIN) / THETA_STEP) + 1 },
  (_, i) => Math.round((THETA_MIN + i * THETA_STEP) * 1000) / 1000,
);

export interface ResponseRecord {
  a: number;
  b: number;
  correct: boolean;
  /** Puzzle family, used for subscore loadings. */
  type?: PuzzleType;
  /** Server-measured latency in ms. */
  elapsedMs?: number;
  /** Strict time budget in ms. */
  budgetMs?: number;
}

export interface PosteriorOptions {
  priorMean?: number;
  priorSd?: number;
  /**
   * Optional per-family discrimination multipliers. When provided, each item's effective
   * discrimination becomes a_i * loading[type]; used to compute domain-specific posteriors.
   */
  typeLoadings?: Partial<Record<PuzzleType, number>>;
}

export interface Posterior {
  /** Posterior mean (EAP). */
  theta: number;
  /** Posterior standard deviation. */
  sd: number;
  /** Normalized posterior weights aligned with THETA_GRID. */
  weights: number[];
}

/**
 * EAP ability estimate under a normal prior. The log posterior is
 *   -0.5 ((theta - priorMean) / priorSd)^2 + sum_i [log P_i or log(1 - P_i)]
 * evaluated on THETA_GRID.
 */
export function estimatePosterior(responses: readonly ResponseRecord[], options: PosteriorOptions = {}): Posterior {
  const priorMean = options.priorMean ?? 0;
  const priorSd = options.priorSd ?? PRIOR_SD;
  const n = THETA_GRID.length;
  const logW = new Float64Array(n);
  let maxLog = -Infinity;

  for (let j = 0; j < n; j++) {
    const theta = THETA_GRID[j] as number;
    let lp = -0.5 * ((theta - priorMean) / priorSd) ** 2;
    for (const r of responses) {
      const loading = options.typeLoadings && r.type ? options.typeLoadings[r.type] : undefined;
      const a = loading === undefined ? r.a : r.a * loading;
      lp += r.correct ? logProbability2pl(theta, a, r.b) : logComplement2pl(theta, a, r.b);
    }
    logW[j] = lp;
    if (lp > maxLog) maxLog = lp;
  }

  const weights: number[] = new Array(n);
  let sumW = 0;
  for (let j = 0; j < n; j++) {
    const w = Math.exp((logW[j] as number) - maxLog);
    weights[j] = w;
    sumW += w;
  }

  let mean = 0;
  for (let j = 0; j < n; j++) mean += (THETA_GRID[j] as number) * (weights[j] as number);
  mean /= sumW;

  let variance = 0;
  for (let j = 0; j < n; j++) {
    const d = (THETA_GRID[j] as number) - mean;
    variance += (weights[j] as number) * d * d;
  }
  variance /= sumW;

  for (let j = 0; j < n; j++) weights[j] = (weights[j] as number) / sumW;

  return { theta: mean, sd: Math.sqrt(Math.max(0, variance)), weights };
}
