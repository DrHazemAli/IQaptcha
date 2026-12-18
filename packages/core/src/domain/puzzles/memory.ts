import {
  MEMORY_TRANSFORMS,
  MEMORY_TRANSFORM_TEXT,
  memoryFlashMs,
  type MemoryTransform,
} from '../constants';
import { itemParameters } from '../params';
import { COLORS, cornerTicks, pathEl, roundedRectPath, svgDocument } from './drawing';
import { deriveSeed, makeRng, type Rng } from './rng';
import type { GeneratedPuzzle, PuzzleMeta } from './types';

type Grid = boolean[][];

interface MemoryTierCfg {
  n: number;
  lit: number;
  transform: MemoryTransform;
}

const MEMORY_TIERS: Record<number, MemoryTierCfg> = {
  1: { n: 3, lit: 3, transform: 'rot90cw' },
  2: { n: 3, lit: 3, transform: 'rot180' },
  3: { n: 3, lit: 4, transform: 'flipH' },
  4: { n: 4, lit: 5, transform: 'rot90cw' },
  5: { n: 4, lit: 6, transform: 'rot180' },
  6: { n: 4, lit: 6, transform: 'flipV' },
  7: { n: 4, lit: 6, transform: 'transpose' },
  8: { n: 4, lit: 7, transform: 'rot90ccw' },
  9: { n: 5, lit: 8, transform: 'transpose' },
  10: { n: 5, lit: 9, transform: 'rot90cw' },
};

export function emptyGrid(n: number): Grid {
  return Array.from({ length: n }, () => Array.from({ length: n }, () => false));
}

export function cloneGrid(g: Grid): Grid {
  return g.map((row) => [...row]);
}

/** Return the transformed grid for a memory item (exported for tests and simulation). */
export function transformGrid(g: Grid, transform: MemoryTransform): Grid {
  const n = g.length;
  const out = emptyGrid(n);
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const v = g[r]?.[c] ?? false;
      let nr = r;
      let nc = c;
      switch (transform) {
        case 'rot90cw':
          nr = c;
          nc = n - 1 - r;
          break;
        case 'rot90ccw':
          nr = n - 1 - c;
          nc = r;
          break;
        case 'rot180':
          nr = n - 1 - r;
          nc = n - 1 - c;
          break;
        case 'flipH':
          nr = r;
          nc = n - 1 - c;
          break;
        case 'flipV':
          nr = n - 1 - r;
          nc = c;
          break;
        case 'transpose':
          nr = c;
          nc = r;
          break;
      }
      const row = out[nr] as boolean[];
      row[nc] = v;
    }
  }
  return out;
}

export function inverseTransform(t: MemoryTransform): MemoryTransform {
  switch (t) {
    case 'rot90cw':
      return 'rot90ccw';
    case 'rot90ccw':
      return 'rot90cw';
    default:
      return t;
  }
}

function gridEquals(a: Grid, b: Grid): boolean {
  if (a.length !== b.length) return false;
  for (let r = 0; r < a.length; r++) {
    for (let c = 0; c < a.length; c++) {
      if (a[r]?.[c] !== b[r]?.[c]) return false;
    }
  }
  return true;
}

export function hammingGrid(a: Grid, b: Grid): number {
  let d = 0;
  for (let r = 0; r < a.length; r++) {
    for (let c = 0; c < a.length; c++) if (a[r]?.[c] !== b[r]?.[c]) d++;
  }
  return d;
}

function randomPattern(n: number, lit: number, rng: Rng): Grid {
  const cells: Array<[number, number]> = [];
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) cells.push([r, c]);
  const chosen = rng.shuffle(cells).slice(0, lit);
  const g = emptyGrid(n);
  for (const [r, c] of chosen) (g[r] as boolean[])[c] = true;
  return g;
}

function swapOneCell(g: Grid, rng: Rng): Grid {
  const n = g.length;
  const lit: Array<[number, number]> = [];
  const dark: Array<[number, number]> = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) ((g[r]?.[c] ? lit : dark) as Array<[number, number]>).push([r, c]);
  }
  const out = cloneGrid(g);
  if (lit.length === 0 || dark.length === 0) return out;
  const [lr, lc] = rng.pick(lit);
  const [dr, dc] = rng.pick(dark);
  (out[lr] as boolean[])[lc] = false;
  (out[dr] as boolean[])[dc] = true;
  return out;
}

export function renderMemoryGrid(grid: Grid, viewport: number, pad: number, rng: Rng): string {
  const n = grid.length;
  const area = viewport - 2 * pad;
  const gap = n === 3 ? 9 : n === 4 ? 7 : 6;
  const cell = (area - gap * (n - 1)) / n;

  let out = pathEl(roundedRectPath(pad - 5, pad - 5, area + 10, area + 10, Math.min(22, cell * 0.3), rng, 0.2), {
    fill: COLORS.white,
    stroke: COLORS.line,
    strokeWidth: 1.5,
  });

  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const x = pad + c * (cell + gap);
      const y = pad + r * (cell + gap);
      const active = grid[r]?.[c] === true;
      out += pathEl(roundedRectPath(x, y, cell, cell, cell * 0.2, rng, 0.16), {
        fill: active ? COLORS.ink : COLORS.ghost,
      });
      if (active) {
        const dotR = Math.max(1.5, cell * 0.085);
        const d = `M${(x + cell / 2 - dotR).toFixed(2)} ${(y + cell / 2).toFixed(2)}a${dotR.toFixed(2)} ${dotR.toFixed(2)} 0 1 0 ${(dotR * 2).toFixed(2)} 0a${dotR.toFixed(2)} ${dotR.toFixed(2)} 0 1 0 ${(-dotR * 2).toFixed(2)} 0Z`;
        out += pathEl(d, { fill: COLORS.accent });
      }
    }
  }
  return out;
}

const FLASH_VIEW = 280;
const FLASH_PAD = 28;
const OPT_VIEW = 140;
const OPT_PAD = 16;

export function generateMemoryPuzzle(tier: number, seed: number): GeneratedPuzzle {
  const rng = makeRng(deriveSeed(seed, `memory:${tier}`));
  const cfg = MEMORY_TIERS[tier] ?? MEMORY_TIERS[10]!;
  const { n, lit, transform } = cfg;

  let orig: Grid = emptyGrid(n);
  let key: Grid = emptyGrid(n);
  let found = false;
  for (let attempt = 0; attempt < 800 && !found; attempt++) {
    orig = randomPattern(n, lit, rng);
    key = transformGrid(orig, transform);
    if (hammingGrid(orig, key) >= 2) found = true;
  }
  if (!found) throw new Error('memory: failed to generate an asymmetric flash pattern');

  const inv = inverseTransform(transform);
  const inverseGrid = transformGrid(orig, inv);
  const untransformed = cloneGrid(orig);

  // Alternative "wrong but plausible" transformations.
  const otherTransforms: Grid[] = [];
  for (const t of rng.shuffle(MEMORY_TRANSFORMS)) {
    if (t === transform) continue;
    const g = transformGrid(orig, t);
    if (gridEquals(g, key) || gridEquals(g, orig) || gridEquals(g, inverseGrid)) continue;
    otherTransforms.push(g);
  }

  const swaps: Grid[] = [];
  for (let i = 0; i < 5; i++) swaps.push(swapOneCell(key, rng));

  // Difficulty-dependent distractor priority:
  //  - tiers 1–3: untransformed original, then the inverse transform, then a subtle swap
  //  - tiers 4–6: untransformed original, inverse transform, swap
  //  - tiers 7–10: another wrong transform first, inverse transform, subtle swap, original last
  const priority: Grid[] =
    tier <= 6
      ? [untransformed, inverseGrid, ...swaps, ...otherTransforms]
      : [...otherTransforms, inverseGrid, ...swaps, untransformed];

  const picked: Grid[] = [];
  const add = (g: Grid): void => {
    if (picked.length >= 3 || gridEquals(g, key)) return;
    if (picked.some((p) => gridEquals(p, g))) return;
    picked.push(g);
  };
  for (const g of priority) {
    if (picked.length >= 3) break;
    add(g);
  }
  for (const t of MEMORY_TRANSFORMS) {
    if (picked.length >= 3) break;
    add(transformGrid(key, t));
  }
  if (picked.length < 3) throw new Error('memory: failed to construct distractors');

  const all: Grid[] = [key, ...picked];
  const order = rng.shuffle([0, 1, 2, 3]);
  const arranged = order.map((i) => all[i] as Grid);
  const correctIndex = order.indexOf(0);

  const stemSvg = svgDocument(
    FLASH_VIEW,
    FLASH_VIEW,
    cornerTicks(FLASH_VIEW, FLASH_VIEW) + renderMemoryGrid(orig, FLASH_VIEW, FLASH_PAD, rng),
  );
  const optionSvgs = arranged.map((g) => svgDocument(OPT_VIEW, OPT_VIEW, renderMemoryGrid(g, OPT_VIEW, OPT_PAD, rng)));

  const flashMs = memoryFlashMs(tier);
  const { a, b } = itemParameters('memory', tier, seed);
  const meta: PuzzleMeta = {
    rule: 'visual-flash-transform',
    variant: 'flash-transform',
    transform,
    inverseTransform: inv,
    gridSize: n,
    litCells: lit,
    originalToKeyHamming: hammingGrid(orig, key),
  };

  return {
    type: 'memory',
    tier,
    seed,
    a,
    b,
    correctIndex,
    instruction: `Memorize the lit cells. Then choose the grid after it is ${MEMORY_TRANSFORM_TEXT[transform]}.`,
    stemSvg,
    optionSvgs,
    flashMs,
    meta,
  };
}
