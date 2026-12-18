import { itemParameters } from '../params';
import { COLORS, circle, cornerTicks, ellipsePath, pathEl, polygonPath, svgDocument, type Point } from './drawing';
import { deriveSeed, makeRng, type Rng } from './rng';
import type { GeneratedPuzzle, PuzzleMeta } from './types';

// ===========================================================================
// Variant A (tiers 1–6): mental rotation of an asymmetric 2D polygon
// ===========================================================================

const ROT_STEM = 240;
const ROT_OPT = 140;
const BASE_R = 42;

interface PolyShape {
  k: number;
  angles: number[]; // degrees, base orientation
  radii: number[];
}

interface Placement {
  rotation: number; // degrees
  mirrored: boolean;
}

function approxEq(a: number, b: number, tol = 1.9): boolean {
  return Math.abs(a - b) <= tol;
}

/** Reject shapes whose radius sequence has a rotational or reflectional symmetry. */
function isAsymmetricRadii(radii: readonly number[]): boolean {
  const k = radii.length;
  for (let shift = 0; shift < k; shift++) {
    let rotSym = shift !== 0; // shift 0 is the identity, not a symmetry
    let refSym = true;
    for (let i = 0; i < k; i++) {
      const r = radii[i] as number;
      if (!approxEq(r, radii[(i + shift) % k] as number)) rotSym = false;
      if (!approxEq(r, radii[(shift - i + 2 * k) % k] as number)) refSym = false;
    }
    if (rotSym || refSym) return false;
  }
  return true;
}

function makeShape(k: number, spread: number, rng: Rng): PolyShape {
  const step = 360 / k;
  for (let attempt = 0; attempt < 400; attempt++) {
    const angles: number[] = [];
    const radii: number[] = [];
    for (let i = 0; i < k; i++) {
      angles.push(-90 + i * step + (rng.next() - 0.5) * step * 0.26);
      radii.push(BASE_R * (1 - spread + spread * rng.next()));
    }
    if (isAsymmetricRadii(radii)) return { k, angles, radii };
  }
  throw new Error('rotation: failed to generate an asymmetric polygon');
}

function shapeVertices(shape: PolyShape, placement: Placement, altVertex = -1, altFactor = 1): Point[] {
  const rad = (placement.rotation * Math.PI) / 180;
  const cosR = Math.cos(rad);
  const sinR = Math.sin(rad);
  const pts: Point[] = [];
  for (let i = 0; i < shape.k; i++) {
    const r = (shape.radii[i] as number) * (i === altVertex ? altFactor : 1);
    const a = ((shape.angles[i] as number) * Math.PI) / 180;
    let x = r * Math.cos(a);
    const y = r * Math.sin(a);
    if (placement.mirrored) x = -x;
    pts.push({ x: x * cosR - y * sinR, y: x * sinR + y * cosR });
  }
  return pts;
}

function drawPolygonShape(
  shape: PolyShape,
  placement: Placement,
  cx: number,
  cy: number,
  rng: Rng,
  altVertex = -1,
  altFactor = 1,
): string {
  const local = shapeVertices(shape, placement, altVertex, altFactor);
  const pts = local.map((p) => ({ x: cx + p.x, y: cy + p.y }));
  let out = pathEl(polygonPath(pts, rng, 0.3), { fill: COLORS.white, stroke: COLORS.ink, strokeWidth: 3.2 });
  const pip = pts[0] as Point;
  out += circle(pip.x, pip.y, 6.2, { fill: COLORS.accent, stroke: COLORS.ink, strokeWidth: 1.8, amp: 0.16 }, rng);
  // A small hollow ring at the centre gives the eye a stable rotation anchor without indicating orientation.
  out += pathEl(ellipsePath(cx, cy, 3.2, 3.2, rng, 0.1), { stroke: COLORS.line, strokeWidth: 1.4 });
  return out;
}

interface PolygonTierCfg {
  ks: number[];
  spread: number;
  alter: number;
  cluster: boolean;
}

const POLY_TIERS: Record<number, PolygonTierCfg> = {
  1: { ks: [5, 6], spread: 0.4, alter: 0.68, cluster: false },
  2: { ks: [5, 6], spread: 0.38, alter: 0.72, cluster: false },
  3: { ks: [6, 7], spread: 0.35, alter: 0.76, cluster: false },
  4: { ks: [6, 7], spread: 0.32, alter: 0.8, cluster: true },
  5: { ks: [7, 8], spread: 0.29, alter: 0.86, cluster: true },
  6: { ks: [7, 8], spread: 0.26, alter: 0.9, cluster: true },
};

function uniqueAngle(rng: Rng, taken: readonly number[], base?: number, cluster = false): number {
  for (let attempt = 0; attempt < 200; attempt++) {
    let angle: number;
    if (cluster && base !== undefined) {
      const offsets = [-25, -20, -15, -10, -5, 5, 10, 15, 20, 25, -30, 30];
      const off = rng.pick(offsets);
      angle = (((base + off) % 360) + 360) % 360;
    } else {
      angle = rng.int(0, 72) * 5;
    }
    if (!taken.includes(angle)) return angle;
  }
  throw new Error('rotation: could not find a unique option angle');
}

function generatePolygonRotation(tier: number, seed: number, rng: Rng): Omit<GeneratedPuzzle, 'a' | 'b'> {
  const cfg = POLY_TIERS[tier] ?? POLY_TIERS[6]!;
  const k = rng.pick(cfg.ks);
  const shape = makeShape(k, cfg.spread, rng);
  const baseRotation = rng.int(0, 24) * 15;

  const keyAngle = rng.int(0, 72) * 5;
  const m1 = uniqueAngle(rng, [keyAngle], keyAngle, cfg.cluster);
  const m2 = uniqueAngle(rng, [keyAngle, m1], keyAngle, cfg.cluster);
  const perturbedAngle = uniqueAngle(rng, [keyAngle, m1, m2], keyAngle, cfg.cluster);
  const altVertex = rng.int(1, k);
  const altFactor = rng.bool() ? cfg.alter : 1 + (1 - cfg.alter) * 0.9;

  interface OptionDef {
    placement: Placement;
    altVertex?: number;
    altFactor?: number;
  }
  const key: OptionDef = { placement: { rotation: keyAngle, mirrored: false } };
  const distractors: OptionDef[] = [
    { placement: { rotation: m1, mirrored: true } },
    { placement: { rotation: m2, mirrored: true } },
    { placement: { rotation: perturbedAngle, mirrored: false }, altVertex, altFactor },
  ];

  const all: OptionDef[] = [key, ...distractors];
  const order = rng.shuffle([0, 1, 2, 3]);
  const arranged = order.map((i) => all[i] as OptionDef);
  const correctIndex = order.indexOf(0);

  const stemSvg = svgDocument(
    ROT_STEM,
    ROT_STEM,
    cornerTicks(ROT_STEM, ROT_STEM) + drawPolygonShape(shape, { rotation: baseRotation, mirrored: false }, 120, 122, rng),
  );
  const optionSvgs = arranged.map((def) =>
    svgDocument(
      ROT_OPT,
      ROT_OPT,
      drawPolygonShape(shape, def.placement, 70, 71, rng, def.altVertex ?? -1, def.altFactor ?? 1),
    ),
  );

  const meta: PuzzleMeta = {
    rule: 'mental-rotation',
    variant: 'polygon',
    vertices: k,
    stemRotation: baseRotation,
    keyRotation: keyAngle,
    mirroredDistractors: 2,
    alteredVertex: altVertex,
    alteredFactor: Number(altFactor.toFixed(3)),
    optionMirrored: arranged.map((d) => d.placement.mirrored),
    optionPerturbed: arranged.map((d) => d.altVertex !== undefined),
  };

  return {
    type: 'rotation',
    tier,
    seed,
    correctIndex,
    instruction: 'Which option shows the same figure rotated — not mirrored?',
    stemSvg,
    optionSvgs,
    meta,
  };
}

// ===========================================================================
// Variant B (tiers 7–10): 3D-projected cube rotation
// ===========================================================================
//
// Reference cube: top face = A, left/front face = B, right face = C.
// A proper 120° rotation about the body diagonal through the visible corner
// cycles the three visible faces: (A,B,C) → (C,A,B) → (B,C,A).
// The three odd permutations can only be produced by reflecting the cube, so
// exactly one of the two non-identity cyclic permutations is the key and all
// three odd permutations are the distractors.

type GlyphShape = 'disc' | 'ring' | 'bullseye' | 'trefoil' | 'triRings' | 'orbit';

interface GlyphSpec {
  shape: GlyphShape;
  color: string;
}

function glyph(shape: GlyphShape, color: string): GlyphSpec {
  return { shape, color };
}

const CUBE_GLYPHS: Record<number, [GlyphSpec, GlyphSpec, GlyphSpec]> = {
  7: [glyph('disc', COLORS.ink), glyph('ring', COLORS.accent), glyph('trefoil', COLORS.teal)],
  8: [glyph('disc', COLORS.ink), glyph('bullseye', COLORS.teal), glyph('trefoil', COLORS.accent)],
  9: [glyph('ring', COLORS.ink), glyph('bullseye', COLORS.ink), glyph('orbit', COLORS.ink)],
  10: [glyph('trefoil', COLORS.ink), glyph('triRings', COLORS.ink), glyph('orbit', COLORS.ink)],
};

function drawGlyph(g: GlyphSpec, cx: number, cy: number, R: number, rng: Rng): string {
  const c = g.color;
  switch (g.shape) {
    case 'disc':
      return circle(cx, cy, R * 0.82, { fill: c, amp: R * 0.03 }, rng);
    case 'ring':
      return pathEl(ellipsePath(cx, cy, R * 0.84, R * 0.84, rng, R * 0.03), { stroke: c, strokeWidth: R * 0.34 });
    case 'bullseye':
      return (
        pathEl(ellipsePath(cx, cy, R * 0.88, R * 0.88, rng, R * 0.03), { stroke: c, strokeWidth: R * 0.24 }) +
        circle(cx, cy, R * 0.3, { fill: c, amp: R * 0.02 }, rng)
      );
    case 'trefoil': {
      let out = '';
      for (let i = 0; i < 3; i++) {
        const a = ((-90 + i * 120) * Math.PI) / 180;
        out += circle(cx + Math.cos(a) * R * 0.52, cy + Math.sin(a) * R * 0.52, R * 0.4, { fill: c, amp: R * 0.025 }, rng);
      }
      return out;
    }
    case 'triRings': {
      let out = '';
      for (let i = 0; i < 3; i++) {
        const a = ((-90 + i * 120) * Math.PI) / 180;
        out += pathEl(ellipsePath(cx + Math.cos(a) * R * 0.52, cy + Math.sin(a) * R * 0.52, R * 0.33, R * 0.33, rng, R * 0.025), {
          stroke: c,
          strokeWidth: R * 0.22,
        });
      }
      return out;
    }
    case 'orbit': {
      let out = pathEl(ellipsePath(cx, cy, R * 0.9, R * 0.9, rng, R * 0.03), { stroke: c, strokeWidth: R * 0.17 });
      for (let i = 0; i < 3; i++) {
        const a = ((-30 + i * 120) * Math.PI) / 180;
        out += circle(cx + Math.cos(a) * R * 0.52, cy + Math.sin(a) * R * 0.52, R * 0.21, { fill: c, amp: R * 0.02 }, rng);
      }
      return out;
    }
  }
}

interface CubeFrame {
  cx: number;
  cy: number;
  w: number;
  h: number;
  d: number;
  glyphR: number;
}

const CUBE_STEM: CubeFrame = { cx: 120, cy: 124, w: 68, h: 39, d: 72, glyphR: 17.5 };
const CUBE_OPT: CubeFrame = { cx: 80, cy: 84, w: 46, h: 26.5, d: 48, glyphR: 12 };

function drawCube(frame: CubeFrame, faces: readonly [GlyphSpec, GlyphSpec, GlyphSpec], rng: Rng): string {
  const { cx, cy, w, h, d } = frame;
  const corner: Point = { x: cx, y: cy };
  const topPts: Point[] = [
    corner,
    { x: cx + w, y: cy - h },
    { x: cx, y: cy - 2 * h },
    { x: cx - w, y: cy - h },
  ];
  const leftPts: Point[] = [
    corner,
    { x: cx - w, y: cy - h },
    { x: cx - w, y: cy - h + d },
    { x: cx, y: cy + d },
  ];
  const rightPts: Point[] = [
    corner,
    { x: cx + w, y: cy - h },
    { x: cx + w, y: cy - h + d },
    { x: cx, y: cy + d },
  ];
  const sw = Math.max(2.4, w * 0.052);
  const edge = { stroke: COLORS.ink, strokeWidth: sw };

  let out = pathEl(polygonPath(leftPts, rng, 0.26), { fill: '#EFE7DA', ...edge });
  out += pathEl(polygonPath(rightPts, rng, 0.26), { fill: '#E7DDCC', ...edge });
  out += pathEl(polygonPath(topPts, rng, 0.26), { fill: COLORS.white, ...edge });

  // Face centres derived from the visible-parallelogram geometry.
  const topC: Point = { x: cx, y: cy - h };
  const leftC: Point = { x: cx - w / 2, y: cy - h / 2 + d / 2 };
  const rightC: Point = { x: cx + w / 2, y: cy - h / 2 + d / 2 };

  out += drawGlyph(faces[0], topC.x, topC.y, frame.glyphR, rng);
  out += drawGlyph(faces[1], leftC.x, leftC.y, frame.glyphR, rng);
  out += drawGlyph(faces[2], rightC.x, rightC.y, frame.glyphR, rng);
  return out;
}

function generateCubeRotation(tier: number, seed: number, rng: Rng): Omit<GeneratedPuzzle, 'a' | 'b'> {
  const labels = CUBE_GLYPHS[tier] ?? CUBE_GLYPHS[10]!;
  type Perm = [number, number, number];
  const cyclic: Perm[] = [
    [1, 2, 0],
    [2, 0, 1],
    // identity [0,1,2] is the reference stem and is not offered as an option
  ];
  const odd: Perm[] = [
    [0, 2, 1],
    [2, 1, 0],
    [1, 0, 2],
  ];
  const key = rng.pick(cyclic);
  const all: Perm[] = [key, ...odd];
  const order = rng.shuffle([0, 1, 2, 3]);
  const arranged = order.map((i) => all[i] as Perm);
  const correctIndex = order.indexOf(0);

  const facesFromPerm = (perm: Perm): [GlyphSpec, GlyphSpec, GlyphSpec] => [
    labels[perm[0]] as GlyphSpec,
    labels[perm[1]] as GlyphSpec,
    labels[perm[2]] as GlyphSpec,
  ];

  const stemSvg = svgDocument(
    ROT_STEM,
    ROT_STEM,
    cornerTicks(ROT_STEM, ROT_STEM) + drawCube(CUBE_STEM, [labels[0], labels[1], labels[2]], rng),
  );
  const optionSvgs = arranged.map((perm) => svgDocument(ROT_OPT, ROT_OPT, drawCube(CUBE_OPT, facesFromPerm(perm), rng)));

  const meta: PuzzleMeta = {
    rule: 'cube-rotation',
    variant: 'cube',
    keyPermutation: key.join(''),
    cyclicKey: true,
    glyphShapes: labels.map((l) => l.shape),
    optionPermutations: arranged.map((p) => p.join('')),
  };

  return {
    type: 'rotation',
    tier,
    seed,
    correctIndex,
    instruction: 'Which cube shows the same cube turned to a new position?',
    stemSvg,
    optionSvgs,
    meta,
  };
}

// ===========================================================================

export function generateRotationPuzzle(tier: number, seed: number): GeneratedPuzzle {
  const rng = makeRng(deriveSeed(seed, `rotation:${tier}`));
  const base = tier <= 6 ? generatePolygonRotation(tier, seed, rng) : generateCubeRotation(tier, seed, rng);
  const { a, b } = itemParameters('rotation', tier, seed);
  return { ...base, a, b };
}
