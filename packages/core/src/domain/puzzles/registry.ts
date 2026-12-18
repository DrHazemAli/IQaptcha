import { TIER_COUNT } from '../constants';
import { generateMatrixPuzzle } from './matrix';
import { generateMemoryPuzzle } from './memory';
import { generateRotationPuzzle } from './rotation';
import { generateSeriesPuzzle } from './series';
import { PUZZLE_TYPES, type GeneratedPuzzle, type PuzzleType } from './types';

export function isPuzzleType(value: unknown): value is PuzzleType {
  return typeof value === 'string' && (PUZZLE_TYPES as readonly string[]).includes(value);
}

export function isValidTier(tier: number): boolean {
  return Number.isInteger(tier) && tier >= 1 && tier <= TIER_COUNT;
}

/**
 * Generate a complete puzzle (stem, four options, key, 2PL parameters) deterministically
 * from a family, difficulty tier and 32-bit seed.
 */
export function generatePuzzle(type: PuzzleType, tier: number, seed: number): GeneratedPuzzle {
  if (!isPuzzleType(type)) throw new TypeError(`unknown puzzle type: ${String(type)}`);
  if (!isValidTier(tier)) throw new RangeError(`tier must be an integer in 1..${TIER_COUNT}, got ${tier}`);
  const normalizedSeed = Number.isFinite(seed) ? Math.trunc(seed) >>> 0 : 0;
  switch (type) {
    case 'matrix':
      return generateMatrixPuzzle(tier, normalizedSeed);
    case 'rotation':
      return generateRotationPuzzle(tier, normalizedSeed);
    case 'series':
      return generateSeriesPuzzle(tier, normalizedSeed);
    case 'memory':
      return generateMemoryPuzzle(tier, normalizedSeed);
  }
}

export { PUZZLE_TYPES };
export type { GeneratedPuzzle, PuzzleType };
