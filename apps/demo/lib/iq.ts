/** Presentation helpers shared by the playground (pure, no server imports). */

export interface IqBand {
  label: string;
  note: string;
}

/** Non-clinical descriptive bands for the profile card. */
export function iqBand(iq: number): IqBand {
  if (iq >= 130) return { label: 'Exceptional range', note: 'Roughly the top 2% of the population.' };
  if (iq >= 120) return { label: 'Superior range', note: 'Roughly the top 9% of the population.' };
  if (iq >= 110) return { label: 'High average', note: 'Roughly the top quarter of the population.' };
  if (iq >= 90) return { label: 'Average range', note: 'The middle half of the population.' };
  if (iq >= 80) return { label: 'Low average', note: 'A common range just below the middle.' };
  if (iq >= 70) return { label: 'Below average', note: 'Roughly the bottom 7% of the population.' };
  return { label: 'Low range', note: 'Roughly the bottom 2% of the population.' };
}

/** "88th percentile", "Top 0.1%" or "Bottom 0.1%". */
export function percentileLabel(percentile: number): string {
  const p = Math.max(0, Math.min(100, percentile));
  if (p < 1) return `Bottom ${p.toFixed(1)}%`;
  if (p > 99) return `Top ${Math.max(0.1, 100 - p).toFixed(1)}%`;
  const n = Math.max(1, Math.min(99, Math.round(p)));
  const mod100 = n % 100;
  const mod10 = n % 10;
  const suffix = mod100 >= 11 && mod100 <= 13 ? 'th' : mod10 === 1 ? 'st' : mod10 === 2 ? 'nd' : mod10 === 3 ? 'rd' : 'th';
  return `${n}${suffix} percentile`;
}

/** Map an indicative subscore (55..165) to a 8..100% bar width. */
export function subscoreWidth(score: number): number {
  return Math.max(8, Math.min(100, Math.round(((score - 55) / 95) * 100)));
}

export function formatDuration(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return '—';
  const s = Math.max(0, Math.round(ms / 1000));
  return s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`;
}

export function formatTimestamp(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
