import { itemParameters } from '../params';
import {
  COLORS,
  circle,
  cornerTicks,
  ellipsePath,
  pathEl,
  roundedRectPath,
  svgDocument,
  type Point,
} from './drawing';
import { drawXorFigure, drawPennantFigure, drawPolygonFigure } from './figures';
import { deriveSeed, makeRng, type Rng } from './rng';
import type { GeneratedPuzzle, PuzzleMeta } from './types';

const BOARD = 360;
const GRID_X = 24;
const GRID_Y = 24;
const CELL = 104;
const OPT = 120;

type AttrKey = 'rotation' | 'dots' | 'fill' | 'mirror';

interface PAttr {
  rot: number;
  dots: number;
  fill: boolean;
  mirror: boolean;
}

interface ProgressionSpec {
  shape: 'polygon' | 'pennant';
  sides: number;
  active: AttrKey[];
  rule: string;
  rotDeltas: number[];
  attrAt: (r: number, c: number) => PAttr;
}

function normDeg(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

function cellCenter(r: number, c: number): Point {
  return { x: GRID_X + c * CELL + CELL / 2, y: GRID_Y + r * CELL + CELL / 2 };
}

function attrAtKey(spec: ProgressionSpec): PAttr {
  return spec.attrAt(2, 2);
}

function attrSig(a: PAttr): string {
  return `${a.rot}|${a.dots}|${a.fill ? 1 : 0}|${a.mirror ? 1 : 0}`;
}

// ---------------------------------------------------------------------------
// Progression matrices (tiers 1–6)
// ---------------------------------------------------------------------------

function buildProgression(tier: number, rng: Rng): ProgressionSpec {
  switch (tier) {
    case 1: {
      const sides = rng.pick([4, 5, 6]);
      const dir = rng.bool() ? 1 : -1;
      const step = 45 * dir;
      const rot0 = rng.int(0, 8) * 15;
      return {
        shape: 'polygon',
        sides,
        active: ['rotation'],
        rule: 'rotation',
        rotDeltas: [45 * dir, -45 * dir, 90 * dir, -90 * dir, 135 * dir],
        attrAt: (_r, c) => ({ rot: normDeg(rot0 + c * step), dots: 0, fill: false, mirror: false }),
      };
    }
    case 2: {
      const sides = rng.pick([5, 6]);
      const byRow = rng.bool();
      const base = rng.int(0, 3);
      return {
        shape: 'polygon',
        sides,
        active: ['dots'],
        rule: 'count',
        rotDeltas: [],
        attrAt: (r, c) => ({ rot: 0, dots: base + (byRow ? r : c), fill: false, mirror: false }),
      };
    }
    case 3: {
      const sides = rng.pick([5, 6]);
      const dir = rng.bool() ? 1 : -1;
      const rot0 = rng.int(0, 8) * 15;
      const d0 = rng.pick([0, 1]);
      return {
        shape: 'polygon',
        sides,
        active: ['rotation', 'dots'],
        rule: 'rotation+count',
        rotDeltas: [45 * dir, -45 * dir, 90 * dir, -90 * dir],
        attrAt: (r, c) => ({ rot: normDeg(rot0 + c * 45 * dir), dots: d0 + r, fill: false, mirror: false }),
      };
    }
    case 4: {
      const sides = rng.pick([5, 6]);
      const dir = rng.bool() ? 1 : -1;
      const rot0 = rng.int(0, 8) * 15;
      const d0 = rng.pick([0, 1]);
      const kf = rng.int(0, 2);
      return {
        shape: 'polygon',
        sides,
        active: ['rotation', 'dots', 'fill'],
        rule: 'rotation+count+fill',
        rotDeltas: [45 * dir, -45 * dir, 90 * dir, -90 * dir],
        attrAt: (r, c) => ({
          rot: normDeg(rot0 + c * 45 * dir),
          dots: d0 + r,
          fill: (r + c + kf) % 2 === 0,
          mirror: false,
        }),
      };
    }
    case 5: {
      const sides = rng.pick([5, 6, 7]);
      const dirR = rng.bool() ? 1 : -1;
      const dirC = rng.bool() ? 1 : -1;
      const rotR = rng.pick([30, 60]) * dirR;
      const rotC = 45 * dirC;
      const rot0 = rng.int(0, 8) * 15;
      const d0 = rng.pick([0, 1]);
      const kf = rng.int(0, 2);
      return {
        shape: 'polygon',
        sides,
        active: ['rotation', 'dots', 'fill'],
        rule: 'rotation+count+fill-advanced',
        rotDeltas: [rotC, -rotC, rotR, -rotR, 45, -45, 30, -30, rotC + rotR, -(rotC + rotR)],
        attrAt: (r, c) => ({
          rot: normDeg(rot0 + r * rotR + c * rotC),
          dots: d0 + r,
          fill: (r + c + kf) % 2 === 0,
          mirror: false,
        }),
      };
    }
    case 6: {
      const km = rng.int(0, 2);
      const kf = rng.int(0, 2);
      const d0 = rng.pick([0, 1]);
      return {
        shape: 'pennant',
        sides: 5,
        active: ['mirror', 'dots', 'fill'],
        rule: 'reflection+count+fill',
        rotDeltas: [],
        attrAt: (r, c) => ({
          rot: 0,
          dots: d0 + r + c,
          fill: (c + kf) % 2 === 0,
          mirror: (r + c + km) % 2 === 1,
        }),
      };
    }
    default:
      throw new RangeError(`buildProgression: unsupported tier ${tier}`);
  }
}

function uniqueBySig(attrs: PAttr[], key: PAttr): PAttr[] {
  const seen = new Set<string>([attrSig(key)]);
  const out: PAttr[] = [];
  for (const a of attrs) {
    const s = attrSig(a);
    if (!seen.has(s)) {
      seen.add(s);
      out.push(a);
    }
  }
  return out;
}

function progressionDistractors(spec: ProgressionSpec, key: PAttr, rng: Rng): PAttr[] {
  const active = spec.active;
  const rotVariants: number[] = [];
  const dotVariants: number[] = [];

  if (active.includes('rotation')) {
    for (const delta of new Set(spec.rotDeltas)) {
      if (delta === 0) continue;
      const rot = normDeg(key.rot + delta);
      if (rot !== key.rot) rotVariants.push(rot);
    }
  }
  if (active.includes('dots')) {
    for (const dd of [1, -1, 2, -2, 3, -3]) {
      const v = key.dots + dd;
      if (v >= 0 && v <= 5) dotVariants.push(v);
    }
  }

  const fillFlip = !key.fill;
  const mirrorFlip = !key.mirror;

  const singles: PAttr[] = [];
  const combos: PAttr[] = [];

  if (active.includes('rotation')) for (const rot of rotVariants) singles.push({ ...key, rot });
  if (active.includes('dots')) for (const dots of dotVariants) singles.push({ ...key, dots });
  if (active.includes('fill')) singles.push({ ...key, fill: fillFlip });
  if (active.includes('mirror')) singles.push({ ...key, mirror: mirrorFlip });

  for (const rot of rotVariants.slice(0, 4)) {
    if (active.includes('dots')) for (const dots of dotVariants.slice(0, 3)) combos.push({ ...key, rot, dots });
    if (active.includes('fill')) combos.push({ ...key, rot, fill: fillFlip });
    if (active.includes('mirror')) combos.push({ ...key, rot, mirror: mirrorFlip });
  }
  if (active.includes('dots')) {
    for (const dots of dotVariants.slice(0, 2)) {
      if (active.includes('fill')) combos.push({ ...key, dots, fill: fillFlip });
      if (active.includes('mirror')) combos.push({ ...key, dots, mirror: mirrorFlip });
    }
  }
  if (active.includes('fill') && active.includes('mirror')) combos.push({ ...key, fill: fillFlip, mirror: mirrorFlip });
  if (active.includes('rotation') && active.includes('dots') && active.includes('fill')) {
    const rot = rotVariants[0];
    const dots = dotVariants[0];
    if (rot !== undefined && dots !== undefined) combos.push({ ...key, rot, dots, fill: fillFlip });
  }

  const singlePool = uniqueBySig(rng.shuffle(singles), key);
  const comboPool = uniqueBySig(rng.shuffle(combos), key);
  const picked: PAttr[] = [];
  const used = new Set<string>([attrSig(key)]);
  const add = (a: PAttr): void => {
    const s = attrSig(a);
    if (picked.length < 3 && !used.has(s)) {
      used.add(s);
      picked.push(a);
    }
  };

  const singleQuota = active.length === 1 ? 3 : 2;
  for (const a of singlePool) {
    if (picked.length >= singleQuota) break;
    add(a);
  }
  for (const a of comboPool) {
    if (picked.length >= 3) break;
    add(a);
  }
  for (const a of rng.shuffle([...singlePool, ...comboPool])) {
    if (picked.length >= 3) break;
    add(a);
  }
  if (picked.length < 3) throw new Error('matrix: could not construct three progression distractors');
  return picked;
}

function renderBoard(
  width: number,
  height: number,
  content: (r: number, c: number, cx: number, cy: number) => string | null,
  rng: Rng,
): string {
  let out = cornerTicks(width, height);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const missing = r === 2 && c === 2;
      const x = GRID_X + c * CELL + 4;
      const y = GRID_Y + r * CELL + 4;
      out += pathEl(roundedRectPath(x, y, 96, 96, 15, rng, 0.2), {
        fill: missing ? COLORS.soft : COLORS.white,
        stroke: missing ? COLORS.accent : COLORS.line,
        strokeWidth: missing ? 1.7 : 1.3,
        dash: missing ? '5 6' : undefined,
      });
    }
  }
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const { x, y } = cellCenter(r, c);
      const body = content(r, c, x, y);
      if (body !== null) {
        out += body;
      } else {
        out += pathEl(ellipsePath(x, y, 17, 17, rng, 0.25), { stroke: COLORS.accent, strokeWidth: 2.2 });
        out += circle(x, y, 4.4, { fill: COLORS.accent, amp: 0.2 }, rng);
      }
    }
  }
  return out;
}

function progressionFigure(spec: ProgressionSpec, attr: PAttr, cx: number, cy: number, radius: number, rng: Rng): string {
  if (spec.shape === 'pennant') {
    return drawPennantFigure({ cx, cy, radius, mirrored: attr.mirror, dots: attr.dots, fill: attr.fill, rng });
  }
  return drawPolygonFigure({
    cx,
    cy,
    radius,
    sides: spec.sides,
    rotationDeg: attr.rot,
    dots: attr.dots,
    fill: attr.fill,
    rng,
  });
}

function generateProgression(tier: number, seed: number, rng: Rng): Omit<GeneratedPuzzle, 'a' | 'b'> {
  const spec = buildProgression(tier, rng);
  const key = attrAtKey(spec);
  const distractors = progressionDistractors(spec, key, rng);
  const all = [key, ...distractors];
  const order = rng.shuffle([0, 1, 2, 3]);
  const arranged = order.map((i) => all[i] as PAttr);
  const correctIndex = order.indexOf(0);

  const stemSvg = svgDocument(
    BOARD,
    BOARD,
    renderBoard(BOARD, BOARD, (r, c, cx, cy) => (r === 2 && c === 2 ? null : progressionFigure(spec, spec.attrAt(r, c), cx, cy, 30, rng)), rng),
  );

  const optionSvgs = arranged.map((attr) => svgDocument(OPT, OPT, progressionFigure(spec, attr, 60, 61, 34, rng)));

  const meta: PuzzleMeta = {
    rule: spec.rule,
    variant: 'progression',
    shape: spec.shape,
    active: [...spec.active],
    sides: spec.sides,
  };

  return {
    type: 'matrix',
    tier,
    seed,
    correctIndex,
    instruction: 'Which tile completes the pattern?',
    stemSvg,
    optionSvgs,
    meta,
  };
}

// ---------------------------------------------------------------------------
// Boolean-overlay XOR matrices (tiers 7–10)
// ---------------------------------------------------------------------------

function randomMask(bits: number, density: number, rng: Rng): number {
  for (let attempt = 0; attempt < 64; attempt++) {
    let mask = 0;
    for (let i = 0; i < bits; i++) if (rng.next() < density) mask |= 1 << i;
    if (mask !== 0) return mask;
  }
  return 1 << rng.int(0, bits);
}

function popcount(x: number): number {
  let c = 0;
  let v = x;
  while (v) {
    v &= v - 1;
    c++;
  }
  return c;
}

interface XorPlan {
  bits: number;
  cells: number[][];
  answer: number;
  distractors: number[];
}

function buildXor(tier: number, rng: Rng): XorPlan {
  const bits = tier === 7 ? 4 : tier === 8 ? 6 : tier === 9 ? 8 : 9;
  const density = tier === 10 ? 0.54 : tier === 7 ? 0.56 : 0.5;
  const full = (1 << bits) - 1;
  const lo = Math.max(2, Math.floor(bits / 3));
  const hi = bits - 2;

  let cells: number[][] = [];
  let answer = 0;
  let ok = false;
  for (let attempt = 0; attempt < 4000 && !ok; attempt++) {
    const r0 = randomMask(bits, density, rng);
    const r1 = randomMask(bits, density, rng);
    if (r0 === r1) continue;
    const r2 = r0 ^ r1;
    if (r2 === 0) continue;
    const c0 = randomMask(bits, density, rng);
    const c1 = randomMask(bits, density, rng);
    if (c0 === c1) continue;
    const c2 = c0 ^ c1;
    if (c2 === 0) continue;
    const rows = [r0, r1, r2];
    const cols = [c0, c1, c2];
    const a = r2 ^ c2;
    const pc = popcount(a);
    if (pc < lo || pc > hi) continue;
    cells = rows.map((rv) => cols.map((cv) => rv ^ cv));
    answer = a;
    ok = true;
  }
  if (!ok) throw new Error('matrix/xor: failed to generate a valid overlay plan');

  const leftOr = (cells[2]?.[0] ?? 0) | (cells[2]?.[1] ?? 0);
  const topOr = (cells[0]?.[2] ?? 0) | (cells[1]?.[2] ?? 0);
  const leftAnd = (cells[2]?.[0] ?? 0) & (cells[2]?.[1] ?? 0);
  const topAnd = (cells[0]?.[2] ?? 0) & (cells[1]?.[2] ?? 0);

  const rawPool = rng.shuffle([leftOr, topOr, leftAnd, topAnd].filter((m) => m !== answer && m > 0 && m <= full));

  const bitOrder = rng.shuffle(Array.from({ length: bits }, (_, i) => i));
  const flipPool: number[] = [];
  for (const b of bitOrder) flipPool.push(answer ^ (1 << b));
  for (let i = 0; i + 1 < bitOrder.length; i++) {
    const a = bitOrder[i] as number;
    const b = bitOrder[i + 1] as number;
    flipPool.push(answer ^ (1 << a) ^ (1 << b));
  }

  const picked: number[] = [];
  const add = (m: number): void => {
    if (picked.length >= 3) return;
    if (m <= 0 || m > full || m === answer || picked.includes(m)) return;
    picked.push(m);
  };

  // Always include one "boolean rule" lure (OR/AND instead of XOR) when one exists, then subtle bit flips.
  const firstRaw = rawPool[0];
  if (firstRaw !== undefined) add(firstRaw);
  for (const m of rng.shuffle(flipPool)) add(m);
  for (const m of rawPool) add(m);
  for (let attempt = 0; picked.length < 3 && attempt < 200; attempt++) add(randomMask(bits, 0.5, rng));
  if (picked.length < 3) throw new Error('matrix/xor: failed to construct distractors');

  return { bits, cells, answer, distractors: picked };
}

function generateXor(tier: number, seed: number, rng: Rng): Omit<GeneratedPuzzle, 'a' | 'b'> {
  const plan = buildXor(tier, rng);
  const all = [plan.answer, ...plan.distractors];
  const order = rng.shuffle([0, 1, 2, 3]);
  const arranged = order.map((i) => all[i] as number);
  const correctIndex = order.indexOf(0);

  const stemSvg = svgDocument(
    BOARD,
    BOARD,
    renderBoard(
      BOARD,
      BOARD,
      (r, c, cx, cy) => (r === 2 && c === 2 ? null : drawXorFigure(cx, cy, plan.cells[r]?.[c] ?? 0, plan.bits, 86, rng)),
      rng,
    ),
  );
  const optionSvgs = arranged.map((mask) => svgDocument(OPT, OPT, drawXorFigure(60, 60, mask, plan.bits, 92, rng)));

  const meta: PuzzleMeta = {
    rule: 'overlay-xor',
    variant: 'xor',
    featureCount: plan.bits,
    answerPopcount: popcount(plan.answer),
  };

  return {
    type: 'matrix',
    tier,
    seed,
    correctIndex,
    instruction: 'Which tile completes the pattern?',
    stemSvg,
    optionSvgs,
    meta,
  };
}

export function generateMatrixPuzzle(tier: number, seed: number): GeneratedPuzzle {
  const rng = makeRng(deriveSeed(seed, `matrix:${tier}`));
  const base = tier <= 6 ? generateProgression(tier, seed, rng) : generateXor(tier, seed, rng);
  const { a, b } = itemParameters('matrix', tier, seed);
  return { ...base, a, b };
}
