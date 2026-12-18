// Domain: constants, statistics, IRT, adaptive CAT, scoring, integrity
export * from './domain/constants';
export * from './domain/stats';
export * from './domain/irt';
export * from './domain/adaptive';
export * from './domain/scoring';
export * from './domain/integrity';
export * from './domain/params';

// Domain: procedural puzzle engines
export { PUZZLE_TYPES } from './domain/puzzles/types';
export type { GeneratedPuzzle, PuzzleMeta, PuzzleType } from './domain/puzzles/types';
export { deriveSeed, hashString, makeRng } from './domain/puzzles/rng';
export type { Rng } from './domain/puzzles/rng';
export { generatePuzzle, isPuzzleType, isValidTier } from './domain/puzzles/registry';
export { generateMatrixPuzzle } from './domain/puzzles/matrix';
export { generateRotationPuzzle } from './domain/puzzles/rotation';
export { generateSeriesPuzzle } from './domain/puzzles/series';
export {
  generateMemoryPuzzle,
  transformGrid,
  inverseTransform,
  renderMemoryGrid,
  emptyGrid,
  cloneGrid,
  hammingGrid,
} from './domain/puzzles/memory';

// Application: protocol + engine
export * from './application/protocol';
export * from './application/engine';

// Infrastructure: tokens, replay store, crypto helpers
export * from './infrastructure/replay';
export {
  TokenError,
  sealSessionToken,
  openSessionToken,
  signResultToken,
  verifyResultToken,
} from './infrastructure/tokens';
export type { TokenErrorCode } from './infrastructure/tokens';
export {
  timingSafeEqual,
  timingSafeEqualString,
  randomHex,
  randomUint32,
  randomBytes,
} from './infrastructure/crypto';
