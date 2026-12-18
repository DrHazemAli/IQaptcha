import { TIER_B, TIER_COUNT, TYPE_BASE_A } from './constants';
import { deriveSeed, makeRng } from './puzzles/rng';
import type { PuzzleType } from './puzzles/types';
import { roundTo } from './stats';

export interface ItemParameters {
  a: number;
  b: number;
}

/**
 * A-priori 2PL parameters for a specific generated item.
 * Nominal tier difficulty gets a small seeded jitter (±0.08 logits); discrimination gets ±0.05.
 */
export function itemParameters(type: PuzzleType, tier: number, seed: number): ItemParameters {
  if (!Number.isInteger(tier) || tier < 1 || tier > TIER_COUNT) {
    throw new RangeError(`tier must be an integer in 1..${TIER_COUNT}, got ${tier}`);
  }
  const rng = makeRng(deriveSeed(seed >>> 0, `params:${type}:${tier}`));
  const bJitter = (rng.next() * 2 - 1) * 0.08;
  const aJitter = (rng.next() * 2 - 1) * 0.05;
  const nominalB = TIER_B[tier - 1] as number;
  const tierA = TYPE_BASE_A[type] * (1.07 - 0.02 * (tier - 1));
  return {
    a: roundTo(tierA + aJitter, 3),
    b: roundTo(nominalB + bJitter, 3),
  };
}
