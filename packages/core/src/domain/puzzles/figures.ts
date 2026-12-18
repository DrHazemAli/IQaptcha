import {
  COLORS,
  circle,
  clamp,
  fmt,
  innerDotPositions,
  pathEl,
  polygonPath,
  roundedRectPath,
  type Point,
} from './drawing';
import type { Rng } from './rng';

export interface FigureOpts {
  cx: number;
  cy: number;
  radius: number;
  rng: Rng;
}

/** Vertices of a regular n-gon, with vertex 0 at `rotationDeg - 90°` (top when rotation = 0). */
export function polygonVertices(cx: number, cy: number, radius: number, sides: number, rotationDeg: number): Point[] {
  const pts: Point[] = [];
  const base = (rotationDeg - 90) * (Math.PI / 180);
  for (let i = 0; i < sides; i++) {
    const a = base + (i * 2 * Math.PI) / sides;
    pts.push({ x: cx + radius * Math.cos(a), y: cy + radius * Math.sin(a) });
  }
  return pts;
}

export interface PolygonFigureOpts extends FigureOpts {
  sides: number;
  rotationDeg: number;
  dots: number;
  fill: boolean;
}

/**
 * Regular polygon with:
 *  - an accent "pip" anchored at vertex 0 (makes rotation visible),
 *  - 0..6 inner dots in a compact cluster,
 *  - hollow (paper) or solid (ink) fill.
 */
export function drawPolygonFigure(o: PolygonFigureOpts): string {
  const { cx, cy, radius, sides, rotationDeg, fill, rng } = o;
  const verts = polygonVertices(cx, cy, radius, sides, rotationDeg);
  const strokeW = Math.max(2, radius * 0.09);
  let out = pathEl(polygonPath(verts, rng, Math.min(0.4, radius * 0.012)), {
    fill: fill ? COLORS.ink : COLORS.white,
    stroke: COLORS.ink,
    strokeWidth: strokeW,
  });

  const spacing = radius * 0.36;
  const dotR = Math.max(1.9, radius * 0.102);
  const dots = clamp(Math.round(o.dots), 0, 6);
  for (const p of innerDotPositions(dots)) {
    out += circle(cx + p.x * spacing, cy + p.y * spacing, dotR, { fill: fill ? COLORS.paper : COLORS.ink, amp: dotR * 0.07 }, rng);
  }

  const pip = verts[0] as Point;
  const pipR = radius * 0.155;
  out += circle(
    pip.x,
    pip.y,
    pipR,
    fill
      ? { fill: COLORS.gold, stroke: COLORS.gold, strokeWidth: 1, amp: pipR * 0.06 }
      : { fill: COLORS.accent, stroke: COLORS.ink, strokeWidth: Math.max(0.9, radius * 0.036), amp: pipR * 0.06 },
    rng,
  );
  return out;
}

export interface PennantOpts extends FigureOpts {
  mirrored: boolean;
  dots: number;
  fill: boolean;
}

/**
 * Asymmetric arrow-head "pennant" pointing right (or left when mirrored).
 * Horizontal mirroring is immediately visible, which makes it suitable for reflection-parity rules.
 */
export function drawPennantFigure(o: PennantOpts): string {
  const { cx, cy, radius: R, mirrored, fill, rng } = o;
  let pts: Point[] = [
    { x: -0.95 * R, y: -0.66 * R },
    { x: 0.92 * R, y: 0 },
    { x: -0.95 * R, y: 0.66 * R },
    { x: -0.48 * R, y: 0 },
  ];
  if (mirrored) pts = pts.map((p) => ({ x: -p.x, y: p.y }));

  let out = pathEl(polygonPath(pts.map((p) => ({ x: cx + p.x, y: cy + p.y })), rng, 0.32), {
    fill: fill ? COLORS.ink : COLORS.white,
    stroke: COLORS.ink,
    strokeWidth: Math.max(2, R * 0.09),
  });

  const spacing = R * 0.3;
  const dotR = Math.max(1.8, R * 0.098);
  const clusterCx = cx + (mirrored ? 0.18 : -0.18) * R;
  const dots = clamp(Math.round(o.dots), 0, 6);
  for (const p of innerDotPositions(dots)) {
    out += circle(clusterCx + p.x * spacing, cy + p.y * spacing, dotR, { fill: fill ? COLORS.paper : COLORS.ink, amp: dotR * 0.07 }, rng);
  }
  return out;
}

const XOR_LAYOUT: Record<number, { cols: number; rows: number; gapRatio: number }> = {
  4: { cols: 2, rows: 2, gapRatio: 0.28 },
  6: { cols: 3, rows: 2, gapRatio: 0.28 },
  8: { cols: 4, rows: 2, gapRatio: 0.28 },
  9: { cols: 3, rows: 3, gapRatio: 0.3 },
};

/**
 * Boolean-overlay figure: a cols×rows grid of feature slots. A set bit draws a solid tile,
 * an unset bit draws a faint ghost tile. Row-major bit order.
 */
export function drawXorFigure(cx: number, cy: number, mask: number, bits: number, area: number, rng: Rng): string {
  const spec = XOR_LAYOUT[bits];
  if (!spec) throw new Error(`drawXorFigure: unsupported bit count ${bits}`);
  const unitW = spec.cols + (spec.cols - 1) * spec.gapRatio;
  const unitH = spec.rows + (spec.rows - 1) * spec.gapRatio;
  const unit = area / Math.max(unitW, unitH);
  const gap = unit * spec.gapRatio;
  const totalW = spec.cols * unit + (spec.cols - 1) * gap;
  const totalH = spec.rows * unit + (spec.rows - 1) * gap;
  const left = cx - totalW / 2;
  const top = cy - totalH / 2;

  const pad = unit * 0.2;
  let out = pathEl(
    roundedRectPath(left - pad, top - pad, totalW + 2 * pad, totalH + 2 * pad, unit * 0.36, rng, 0.14),
    { fill: COLORS.white, stroke: COLORS.line, strokeWidth: Math.max(1.1, unit * 0.06) },
  );

  for (let r = 0; r < spec.rows; r++) {
    for (let c = 0; c < spec.cols; c++) {
      const bit = r * spec.cols + c;
      const active = ((mask >> bit) & 1) === 1;
      const x = left + c * (unit + gap);
      const y = top + r * (unit + gap);
      out += pathEl(roundedRectPath(x, y, unit, unit, unit * 0.25, rng, 0.16), {
        fill: active ? COLORS.ink : COLORS.ghost,
      });
    }
  }
  return out;
}

/** Small utility used by the series renderer to avoid repeated string math. */
export function figureLabel(prefix: string, index: number): string {
  return `${prefix}-${fmt(index)}`;
}
