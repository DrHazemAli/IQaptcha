import {
  DOMAIN_LOADINGS,
  IQ_MEAN,
  IQ_REPORT_MAX,
  IQ_REPORT_MIN,
  IQ_SD,
  SPEED_REF_MEAN,
  SPEED_REF_SD,
  SPEED_SCORE_MAX,
  SUBSCORE_MAX,
  SUBSCORE_MIN,
  type CognitiveDomain,
} from './constants';
import { estimatePosterior, type ResponseRecord } from './irt';
import type { PuzzleType } from './puzzles/types';
import { clampNumber, normalCdf, roundTo } from './stats';

export type ScoredResponse = ResponseRecord & { type: PuzzleType; elapsedMs: number; budgetMs: number };

export interface ConfidenceInterval {
  /** Confidence level (0.95). */
  level: number;
  lower: number;
  upper: number;
  /** Half-width of the interval in IQ points. */
  margin: number;
  /** Standard error of measurement in IQ points (posterior SD × 15). */
  sem: number;
}

export interface Subscores {
  fluid_reasoning: number;
  spatial_processing: number;
  working_memory: number;
  processing_speed: number;
}

export interface ScoreResult {
  iq_score: number;
  percentile: number;
  confidence_interval: ConfidenceInterval;
  subscores: Subscores;
  /** Continuous EAP ability (logits) before rounding/clamping. */
  theta: number;
  /** Posterior SD in logits. */
  sem_theta: number;
}

export function iqFromTheta(theta: number): number {
  return clampNumber(Math.round(IQ_MEAN + IQ_SD * theta), IQ_REPORT_MIN, IQ_REPORT_MAX);
}

export function percentileFromTheta(theta: number): number {
  return roundTo(clampNumber(normalCdf(theta) * 100, 0.1, 99.9), 1);
}

/** Behavioural processing-speed index (see PSYCHOMETRICS.md §6.4). */
export function processingSpeedScore(responses: readonly ScoredResponse[]): number {
  if (responses.length === 0) return IQ_MEAN;
  let sum = 0;
  for (const r of responses) {
    const u = clampNumber(r.elapsedMs / Math.max(1, r.budgetMs), 0, 1);
    sum += r.correct ? 1 - u : -0.4 * u;
  }
  const raw = sum / responses.length;
  const index = Math.round(IQ_MEAN + IQ_SD * ((raw - SPEED_REF_MEAN) / SPEED_REF_SD));
  return clampNumber(index, SUBSCORE_MIN, SPEED_SCORE_MAX);
}

/** Domain subscore as shrink-to-population-mean EAP with loading-weighted discriminations. */
export function domainSubscore(responses: readonly ScoredResponse[], domain: CognitiveDomain): number {
  const loadings: Partial<Record<PuzzleType, number>> = {};
  for (const t of Object.keys(DOMAIN_LOADINGS) as PuzzleType[]) loadings[t] = DOMAIN_LOADINGS[t][domain];
  const est = estimatePosterior(responses, { typeLoadings: loadings });
  return clampNumber(Math.round(IQ_MEAN + IQ_SD * est.theta), SUBSCORE_MIN, SUBSCORE_MAX);
}

/**
 * Compute the full score profile from graded responses.
 * Only call this for sessions that passed integrity checks.
 */
export function computeScore(responses: readonly ScoredResponse[]): ScoreResult {
  const est = estimatePosterior(responses);
  const semIq = IQ_SD * est.sd;
  const margin = Math.round(1.96 * semIq);
  const lower = Math.round(IQ_MEAN + IQ_SD * (est.theta - 1.96 * est.sd));
  const upper = Math.round(IQ_MEAN + IQ_SD * (est.theta + 1.96 * est.sd));

  const subscores: Subscores = {
    fluid_reasoning: domainSubscore(responses, 'fluid_reasoning'),
    spatial_processing: domainSubscore(responses, 'spatial_processing'),
    working_memory: domainSubscore(responses, 'working_memory'),
    processing_speed: processingSpeedScore(responses),
  };

  return {
    iq_score: iqFromTheta(est.theta),
    percentile: percentileFromTheta(est.theta),
    confidence_interval: {
      level: 0.95,
      lower,
      upper,
      margin,
      sem: roundTo(semIq, 1),
    },
    subscores,
    theta: est.theta,
    sem_theta: est.sd,
  };
}
