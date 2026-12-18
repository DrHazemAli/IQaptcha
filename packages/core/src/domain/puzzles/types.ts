/** The four procedural puzzle families. */
export type PuzzleType = 'matrix' | 'rotation' | 'series' | 'memory';

export const PUZZLE_TYPES: readonly PuzzleType[] = ['matrix', 'rotation', 'series', 'memory'];

export interface PuzzleMeta {
  /** Human-readable rule label used by tests, docs and analytics (never sent to clients). */
  rule: string;
  /** Sub-variant inside the family. */
  variant: string;
  [key: string]: unknown;
}

/** Server-internal puzzle representation. Client projections strip everything except rendering data. */
export interface GeneratedPuzzle {
  type: PuzzleType;
  /** 1..10, maps to a nominal 2PL difficulty tier. */
  tier: number;
  /** 32-bit seed that deterministically regenerates this puzzle. */
  seed: number;
  /** 2PL discrimination. */
  a: number;
  /** 2PL difficulty (logits). */
  b: number;
  /** Index (0..3) of the correct option after shuffling. */
  correctIndex: number;
  /** Generic instruction shown by the widget. */
  instruction: string;
  /** Puzzle stem as an SVG string (paths only). */
  stemSvg: string;
  /** Four option SVGs (paths only), in shuffled display order. */
  optionSvgs: string[];
  /** Memory items only: how long the flash stimulus stays visible. */
  flashMs?: number;
  /** Internal metadata. */
  meta: PuzzleMeta;
}
