import type { PuzzleType } from './puzzles/types';

/** Number of calibrated difficulty tiers. */
export const TIER_COUNT = 10;

/**
 * Target IQ for each difficulty tier (index 0 = tier 1).
 * Denser around the population mean, where most examinees and most information demand cluster.
 *   tier: 1   2   3   4   5    6    7    8    9   10
 *   IQ:   75  85  95  100 105  115  125  135  145  155
 */
export const TIER_IQ: readonly number[] = [75, 85, 95, 100, 105, 115, 125, 135, 145, 155];

/** Nominal 2PL difficulty b for each tier: (IQ - 100) / 15. */
export const TIER_B: readonly number[] = TIER_IQ.map((iq) => (iq - 100) / 15);

export const IQ_MEAN = 100;
export const IQ_SD = 15;

/** Prior SD for EAP ability estimation (deliberately broader than the population). */
export const PRIOR_SD = 1.8;

/** Adaptive target offsets (logits). */
export const JUMP_UP = 0.85;
export const JUMP_FAST = 1.1;
export const JUMP_DOWN = 0.55;

/** A correct response is "fast" when latency is at most this fraction of the budget. */
export const FAST_FRACTION = 0.5;

/** Stopping thresholds on the posterior SD after 5 and 6 items (hard stop at 7). */
export const MIN_ITEMS = 5;
export const MAX_ITEMS = 7;
export const STOP_SD_AFTER_5 = 0.565;
export const STOP_SD_AFTER_6 = 0.515;

/** Server-side timing rules. */
export const TIMEOUT_GRACE_MS = 1200;
export const MIN_HUMAN_MS = 400;

/** Integrity rules. */
export const MAX_STRIKES = 2;
/** Widget-side dedupe window for blur/visibility leave events (documented for transparency). */
export const LEAVE_DEDUPE_MS = 700;

/** Reporting rails. */
export const IQ_REPORT_MIN = 55;
export const IQ_REPORT_MAX = 165;
export const SUBSCORE_MIN = 55;
export const SUBSCORE_MAX = 165;
export const SPEED_SCORE_MAX = 160;

/** Token lifetimes. */
export const SESSION_TTL_SECONDS = 15 * 60;
export const RESULT_TTL_SECONDS = 10 * 60;

/** Base discrimination by puzzle family. */
export const TYPE_BASE_A: Readonly<Record<PuzzleType, number>> = {
  matrix: 2.2,
  rotation: 1.95,
  series: 2.05,
  memory: 1.65,
};

/** Memory flash duration: 1700 ms (tier 1) down to 1250 ms (tier 10). */
export function memoryFlashMs(tier: number): number {
  return 1700 - 50 * (tier - 1);
}

/** Memory response window after the flash: 13.0 s down to 8.5 s. */
export function memoryResponseMs(tier: number): number {
  return 13000 - 500 * (tier - 1);
}

/** Strict per-item time budget in milliseconds. */
export function getBudgetMs(type: PuzzleType, tier: number): number {
  switch (type) {
    case 'matrix':
      return 24000 - 1000 * (tier - 1);
    case 'rotation':
      return 20000 - 700 * (tier - 1);
    case 'series':
      return 20000 - 700 * (tier - 1);
    case 'memory':
      return memoryFlashMs(tier) + memoryResponseMs(tier);
  }
}

/** How a memory flash is transformed before matching. */
export type MemoryTransform = 'rot90cw' | 'rot90ccw' | 'rot180' | 'flipH' | 'flipV' | 'transpose';

export const MEMORY_TRANSFORMS: readonly MemoryTransform[] = [
  'rot90cw',
  'rot90ccw',
  'rot180',
  'flipH',
  'flipV',
  'transpose',
];

export const MEMORY_TRANSFORM_TEXT: Readonly<Record<MemoryTransform, string>> = {
  rot90cw: 'rotated 90° clockwise',
  rot90ccw: 'rotated 90° counter-clockwise',
  rot180: 'rotated 180°',
  flipH: 'flipped left to right',
  flipV: 'flipped top to bottom',
  transpose: 'transposed (rows become columns)',
};

/** Subscore domains. */
export type DomainName = 'fluid_reasoning' | 'spatial_processing' | 'working_memory' | 'processing_speed';
export const COGNITIVE_DOMAINS: readonly Exclude<DomainName, 'processing_speed'>[] = [
  'fluid_reasoning',
  'spatial_processing',
  'working_memory',
];

export type CognitiveDomain = (typeof COGNITIVE_DOMAINS)[number];

/** Item-family loadings on the three ability domains. */
export const DOMAIN_LOADINGS: Readonly<Record<PuzzleType, Readonly<Record<CognitiveDomain, number>>>> = {
  matrix: { fluid_reasoning: 0.95, spatial_processing: 0.55, working_memory: 0.35 },
  rotation: { fluid_reasoning: 0.45, spatial_processing: 0.95, working_memory: 0.35 },
  series: { fluid_reasoning: 0.95, spatial_processing: 0.3, working_memory: 0.45 },
  memory: { fluid_reasoning: 0.3, spatial_processing: 0.45, working_memory: 0.95 },
};

/** Reference constants for the behavioural processing-speed index. */
export const SPEED_REF_MEAN = 0.22;
export const SPEED_REF_SD = 0.2;
