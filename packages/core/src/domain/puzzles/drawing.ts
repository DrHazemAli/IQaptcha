import type { Rng } from './rng';

export interface Point {
  x: number;
  y: number;
}

/** Warm "lab paper" palette shared by every puzzle SVG. */
export const COLORS = {
  ink: '#1B1E23',
  paper: '#FFFDF8',
  white: '#FFFFFF',
  accent: '#E4572E',
  teal: '#177E79',
  gold: '#F0A81B',
  ghost: '#ECE3D6',
  line: '#D8CCBA',
  soft: '#F5EFE5',
  pale: '#E7DED0',
} as const;

export interface Paint {
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  opacity?: number;
  dash?: string;
}

export function fmt(value: number): string {
  return (Math.round(value * 100) / 100).toString();
}

function jitter(value: number, rng: Rng | undefined, amp: number): number {
  if (!rng || amp <= 0) return value;
  return value + (rng.next() - 0.5) * 2 * amp;
}

export function paintAttrs(p: Paint): string {
  let out = ` fill="${p.fill ?? 'none'}"`;
  if (p.stroke) {
    out += ` stroke="${p.stroke}" stroke-width="${fmt(p.strokeWidth ?? 2.4)}" stroke-linecap="round" stroke-linejoin="round"`;
  }
  if (p.opacity !== undefined) out += ` opacity="${fmt(p.opacity)}"`;
  if (p.dash) out += ` stroke-dasharray="${p.dash}"`;
  return out;
}

export function pathEl(d: string, p: Paint = {}): string {
  return `<path d="${d}"${paintAttrs(p)}/>`;
}

/** Rounded rectangle as a path; all coordinates (and radius) can be slightly jittered. */
export function roundedRectPath(
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  rng?: Rng,
  amp = 0,
): string {
  const x0 = jitter(x, rng, amp);
  const y0 = jitter(y, rng, amp);
  const w0 = jitter(w, rng, amp);
  const h0 = jitter(h, rng, amp);
  const r0 = Math.max(0.5, jitter(r, rng, amp * 0.4));
  const x1 = x0 + w0;
  const y1 = y0 + h0;
  return [
    `M${fmt(x0 + r0)} ${fmt(y0)}`,
    `L${fmt(x1 - r0)} ${fmt(y0)}`,
    `Q${fmt(x1)} ${fmt(y0)} ${fmt(x1)} ${fmt(y0 + r0)}`,
    `L${fmt(x1)} ${fmt(y1 - r0)}`,
    `Q${fmt(x1)} ${fmt(y1)} ${fmt(x1 - r0)} ${fmt(y1)}`,
    `L${fmt(x0 + r0)} ${fmt(y1)}`,
    `Q${fmt(x0)} ${fmt(y1)} ${fmt(x0)} ${fmt(y1 - r0)}`,
    `L${fmt(x0)} ${fmt(y0 + r0)}`,
    `Q${fmt(x0)} ${fmt(y0)} ${fmt(x0 + r0)} ${fmt(y0)}`,
    'Z',
  ].join('');
}

/** Closed polygon path with per-vertex jitter. */
export function polygonPath(points: readonly Point[], rng?: Rng, amp = 0.3): string {
  if (points.length === 0) return '';
  const pts = points.map((p) => ({ x: jitter(p.x, rng, amp), y: jitter(p.y, rng, amp) }));
  const first = pts[0] as Point;
  let d = `M${fmt(first.x)} ${fmt(first.y)}`;
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i] as Point;
    d += `L${fmt(p.x)} ${fmt(p.y)}`;
  }
  return `${d}Z`;
}

/** Ellipse (circle when radii are equal) as two arcs, with jitter. */
export function ellipsePath(cx: number, cy: number, rx: number, ry: number, rng?: Rng, amp = 0.22): string {
  const x = jitter(cx, rng, amp);
  const y = jitter(cy, rng, amp);
  const a = Math.max(0.2, jitter(rx, rng, amp));
  const b = Math.max(0.2, jitter(ry, rng, amp));
  const d = 2 * a;
  return `M${fmt(x - a)} ${fmt(y)}a${fmt(a)} ${fmt(b)} 0 1 0 ${fmt(d)} 0a${fmt(a)} ${fmt(b)} 0 1 0 ${fmt(-d)} 0Z`;
}

export interface CircleOpts {
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  amp?: number;
}

export function circle(cx: number, cy: number, r: number, opts: CircleOpts, rng?: Rng): string {
  const d = ellipsePath(cx, cy, r, r, rng, opts.amp ?? 0.22);
  return pathEl(d, { fill: opts.fill ?? COLORS.ink, stroke: opts.stroke, strokeWidth: opts.strokeWidth });
}

export function lineD(a: Point, b: Point): string {
  return `M${fmt(a.x)} ${fmt(a.y)}L${fmt(b.x)} ${fmt(b.y)}`;
}

/** Small corner registration ticks: subtle "instrument" framing for puzzle canvases. */
export function cornerTicks(width: number, height: number, inset = 10, len = 8, color = COLORS.line): string {
  const segs: Array<[Point, Point]> = [
    [{ x: inset, y: inset + len }, { x: inset, y: inset }],
    [{ x: inset, y: inset }, { x: inset + len, y: inset }],
    [{ x: width - inset - len, y: inset }, { x: width - inset, y: inset }],
    [{ x: width - inset, y: inset }, { x: width - inset, y: inset + len }],
    [{ x: inset, y: height - inset - len }, { x: inset, y: height - inset }],
    [{ x: inset, y: height - inset }, { x: inset + len, y: height - inset }],
    [{ x: width - inset - len, y: height - inset }, { x: width - inset, y: height - inset }],
    [{ x: width - inset, y: height - inset }, { x: width - inset, y: height - inset - len }],
  ];
  let d = '';
  for (const [a, b] of segs) d += lineD(a, b);
  return pathEl(d, { stroke: color, strokeWidth: 1.6 });
}

export function svgDocument(width: number, height: number, body: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">${body}</svg>`;
}

/**
 * Positions for 0..6 inner dots, in units of spacing `d` relative to (0,0).
 * 2-col layouts are screen-horizontal so that inside a symmetric polygon they stay visually identical under mirror.
 */
export function innerDotPositions(count: number): Point[] {
  switch (count) {
    case 0:
      return [];
    case 1:
      return [{ x: 0, y: 0 }];
    case 2:
      return [
        { x: -0.7, y: 0 },
        { x: 0.7, y: 0 },
      ];
    case 3:
      return [
        { x: 0, y: -0.8 },
        { x: -0.75, y: 0.55 },
        { x: 0.75, y: 0.55 },
      ];
    case 4:
      return [
        { x: -0.62, y: -0.62 },
        { x: 0.62, y: -0.62 },
        { x: -0.62, y: 0.62 },
        { x: 0.62, y: 0.62 },
      ];
    case 5:
      return [
        { x: -0.62, y: -0.62 },
        { x: 0.62, y: -0.62 },
        { x: -0.62, y: 0.62 },
        { x: 0.62, y: 0.62 },
        { x: 0, y: 0 },
      ];
    case 6:
      return [
        { x: -0.62, y: -0.82 },
        { x: 0.62, y: -0.82 },
        { x: -0.62, y: 0 },
        { x: 0.62, y: 0 },
        { x: -0.62, y: 0.82 },
        { x: 0.62, y: 0.82 },
      ];
    default:
      return [];
  }
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
