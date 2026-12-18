import { itemParameters } from '../params';
import {
  COLORS,
  circle,
  cornerTicks,
  ellipsePath,
  pathEl,
  roundedRectPath,
  svgDocument,
} from './drawing';
import { drawPolygonFigure } from './figures';
import { deriveSeed, makeRng, type Rng } from './rng';
import type { GeneratedPuzzle, PuzzleMeta } from './types';

const STEM_W = 440;
const STEM_H = 140;
const OPT = 120;

const TILE_W = 78;
const TILE_H = 108;
const TILE_GAP = 9;
const TILE_X0 = (STEM_W - (5 * TILE_W + 4 * TILE_GAP)) / 2; // 7
const TILE_Y0 = 16;

type AttrKey = 'sides' | 'rotation' | 'dots' | 'fill';

interface SeriesSpec {
  rule: string;
  sides0: number;
  rot0: number;
  rotStep: number;
  sidesStep: number;
  dotsMode: 'const' | 'inc' | 'alt';
  dotsConst: number;
  dotsStart: number;
  dotsPhase: number;
  fillMode: 'const' | 'alt' | 'followDots';
  fillConst: boolean;
  fillPhase: number;
  active: AttrKey[];
}

interface SAttr {
  sides: number;
  rot: number;
  dots: number;
  fill: boolean;
}

function normDeg(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

function buildSeriesSpec(tier: number, rng: Rng): SeriesSpec {
  const sides0 = rng.pick([3, 4]);
  const rot0 = rng.int(0, 24) * 15;
  const dir = rng.bool() ? 1 : -1;
  const dotsStart = rng.pick([0, 1]);
  const dotsPhase = rng.int(0, 2);
  const fillPhase = rng.int(0, 2);
  const fillConst = rng.bool();

  const base = {
    sides0,
    rot0,
    sidesStep: 1,
    dotsConst: 0,
    dotsStart,
    dotsPhase,
    fillConst,
    fillPhase,
  };

  switch (tier) {
    case 1:
      return {
        ...base,
        rule: 'sides+fill',
        rotStep: 0,
        dotsMode: 'const',
        fillMode: 'alt',
        active: ['sides', 'fill'],
      };
    case 2:
      return {
        ...base,
        rule: 'sides+rotation',
        rotStep: 90 * dir,
        dotsMode: 'const',
        fillMode: 'const',
        active: ['sides', 'rotation'],
      };
    case 3:
      return {
        ...base,
        rule: 'sides+rotation+fill',
        rotStep: 45 * dir,
        dotsMode: 'const',
        fillMode: 'alt',
        active: ['sides', 'rotation', 'fill'],
      };
    case 4:
      return {
        ...base,
        rule: 'sides+rotation+dots',
        rotStep: 60 * dir,
        dotsMode: 'inc',
        fillMode: 'const',
        active: ['sides', 'rotation', 'dots'],
      };
    case 5:
      return {
        ...base,
        rule: 'sides+rotation+dots',
        rotStep: 45 * dir,
        dotsMode: 'inc',
        fillMode: 'const',
        active: ['sides', 'rotation', 'dots'],
      };
    case 6:
      return {
        ...base,
        rule: 'sides+dots+fill',
        rotStep: 0,
        dotsMode: 'alt',
        fillMode: 'followDots',
        active: ['sides', 'dots', 'fill'],
      };
    case 7:
      return {
        ...base,
        rule: 'sides+rotation+dots+fill',
        rotStep: 30 * dir,
        dotsMode: 'alt',
        fillMode: 'alt',
        active: ['sides', 'rotation', 'dots', 'fill'],
      };
    case 8:
      return {
        ...base,
        rule: 'sides+rotation+dots+fill',
        rotStep: 45 * dir,
        dotsMode: 'inc',
        fillMode: 'alt',
        active: ['sides', 'rotation', 'dots', 'fill'],
      };
    case 9:
      return {
        ...base,
        rule: 'sides+rotation+dots+fill',
        rotStep: 30 * dir,
        dotsMode: 'inc',
        fillMode: 'alt',
        active: ['sides', 'rotation', 'dots', 'fill'],
      };
    case 10:
      return {
        ...base,
        rule: 'sides+rotation+dots+fill',
        rotStep: 30 * dir,
        dotsMode: 'alt',
        fillMode: 'alt',
        active: ['sides', 'rotation', 'dots', 'fill'],
      };
    default:
      throw new RangeError(`series: unsupported tier ${tier}`);
  }
}

function attrAt(spec: SeriesSpec, p: number): SAttr {
  let dots: number;
  if (spec.dotsMode === 'const') dots = spec.dotsConst;
  else if (spec.dotsMode === 'inc') dots = spec.dotsStart + p;
  else dots = p % 2 === spec.dotsPhase ? 1 : 0;

  let fill: boolean;
  if (spec.fillMode === 'const') fill = spec.fillConst;
  else if (spec.fillMode === 'alt') fill = p % 2 === spec.fillPhase;
  else fill = dots === 1;

  return {
    sides: spec.sides0 + p * spec.sidesStep,
    rot: normDeg(spec.rot0 + p * spec.rotStep),
    dots,
    fill,
  };
}

function attrSig(a: SAttr): string {
  return `${a.sides}|${a.rot}|${a.dots}|${a.fill ? 1 : 0}`;
}

function seriesDistractors(spec: SeriesSpec, key: SAttr, rng: Rng): SAttr[] {
  const active = spec.active;

  const sidesVariants: number[] = [];
  if (active.includes('sides')) {
    for (const d of [1, -1, 2, -2]) {
      const v = key.sides + d;
      if (v >= 3 && v <= 10) sidesVariants.push(v);
    }
  }
  const rotVariants: number[] = [];
  if (active.includes('rotation') && spec.rotStep !== 0) {
    for (const d of [spec.rotStep, -spec.rotStep, 2 * spec.rotStep, -2 * spec.rotStep, 0.5 * spec.rotStep, -0.5 * spec.rotStep]) {
      if (d === 0) continue;
      const v = normDeg(key.rot + d);
      if (v !== key.rot && Number.isInteger(v)) rotVariants.push(v);
    }
  }
  const dotsVariants: number[] = [];
  if (active.includes('dots')) {
    for (const d of [1, -1, 2, -2, 3, -3]) {
      const v = key.dots + d;
      if (v >= 0 && v <= 5 && v !== key.dots) dotsVariants.push(v);
    }
  }
  const fillFlip = !key.fill;

  const singles: SAttr[] = [];
  const combos: SAttr[] = [];
  if (active.includes('sides')) for (const sides of sidesVariants) singles.push({ ...key, sides });
  if (active.includes('rotation')) for (const rot of rotVariants) singles.push({ ...key, rot });
  if (active.includes('dots')) for (const dots of dotsVariants) singles.push({ ...key, dots });
  if (active.includes('fill')) singles.push({ ...key, fill: fillFlip });

  for (const sides of sidesVariants.slice(0, 3)) {
    if (active.includes('rotation')) for (const rot of rotVariants.slice(0, 3)) combos.push({ ...key, sides, rot });
    if (active.includes('dots')) for (const dots of dotsVariants.slice(0, 2)) combos.push({ ...key, sides, dots });
    if (active.includes('fill')) combos.push({ ...key, sides, fill: fillFlip });
  }
  for (const rot of rotVariants.slice(0, 3)) {
    if (active.includes('dots')) for (const dots of dotsVariants.slice(0, 2)) combos.push({ ...key, rot, dots });
    if (active.includes('fill')) combos.push({ ...key, rot, fill: fillFlip });
  }
  if (active.includes('dots') && active.includes('fill')) {
    for (const dots of dotsVariants.slice(0, 2)) combos.push({ ...key, dots, fill: fillFlip });
  }

  const dedupe = (list: SAttr[]): SAttr[] => {
    const seen = new Set<string>([attrSig(key)]);
    const out: SAttr[] = [];
    for (const a of list) {
      const s = attrSig(a);
      if (!seen.has(s)) {
        seen.add(s);
        out.push(a);
      }
    }
    return out;
  };

  const singlePool = dedupe(rng.shuffle(singles));
  const comboPool = dedupe(rng.shuffle(combos));
  const picked: SAttr[] = [];
  const used = new Set<string>([attrSig(key)]);
  const add = (a: SAttr): void => {
    const s = attrSig(a);
    if (picked.length < 3 && !used.has(s)) {
      used.add(s);
      picked.push(a);
    }
  };

  for (const a of singlePool) {
    if (picked.length >= 2) break;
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
  if (picked.length < 3) throw new Error('series: could not construct three distractors');
  return picked;
}

function renderFigure(attr: SAttr, cx: number, cy: number, radius: number, rng: Rng): string {
  return drawPolygonFigure({
    cx,
    cy,
    radius,
    sides: attr.sides,
    rotationDeg: attr.rot,
    dots: attr.dots,
    fill: attr.fill,
    rng,
  });
}

function tileX(i: number): number {
  return TILE_X0 + i * (TILE_W + TILE_GAP);
}

export function generateSeriesPuzzle(tier: number, seed: number): GeneratedPuzzle {
  const rng = makeRng(deriveSeed(seed, `series:${tier}`));
  const spec = buildSeriesSpec(tier, rng);
  const key = attrAt(spec, 4);
  const distractors = seriesDistractors(spec, key, rng);
  const all = [key, ...distractors];
  const order = rng.shuffle([0, 1, 2, 3]);
  const arranged = order.map((i) => all[i] as SAttr);
  const correctIndex = order.indexOf(0);

  // Stem: four sequence figures then a missing-slot placeholder.
  let stem = cornerTicks(STEM_W, STEM_H);
  for (let i = 0; i < 5; i++) {
    const x = tileX(i);
    const missing = i === 4;
    stem += pathEl(roundedRectPath(x, TILE_Y0, TILE_W, TILE_H, 16, rng, 0.2), {
      fill: missing ? COLORS.soft : COLORS.white,
      stroke: missing ? COLORS.accent : COLORS.line,
      strokeWidth: missing ? 1.7 : 1.3,
      dash: missing ? '5 6' : undefined,
    });
    if (missing) {
      const cx = x + TILE_W / 2;
      const cy = TILE_Y0 + TILE_H / 2;
      stem += pathEl(ellipsePath(cx, cy, 15, 15, rng, 0.22), { stroke: COLORS.accent, strokeWidth: 2.1 });
      stem += circle(cx, cy, 4, { fill: COLORS.accent, amp: 0.2 }, rng);
    } else {
      const cx = x + TILE_W / 2;
      const cy = TILE_Y0 + TILE_H / 2;
      stem += renderFigure(attrAt(spec, i), cx, cy, 26.5, rng);
    }
  }

  const stemSvg = svgDocument(STEM_W, STEM_H, stem);
  const optionSvgs = arranged.map((attr) => svgDocument(OPT, OPT, renderFigure(attr, 60, 61, 34, rng)));

  const meta: PuzzleMeta = {
    rule: spec.rule,
    variant: 'attributes',
    active: [...spec.active],
    key: { ...key },
    steps: { sides: spec.sidesStep, rotation: spec.rotStep },
  };

  const params = itemParameters('series', tier, seed);

  return {
    type: 'series',
    tier,
    seed,
    a: params.a,
    b: params.b,
    correctIndex,
    instruction: 'What comes next in the sequence?',
    stemSvg,
    optionSvgs,
    meta,
  };
}
