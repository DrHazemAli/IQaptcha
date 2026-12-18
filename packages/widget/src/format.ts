/** Small formatting + SVG helpers used by the widget (not exported publicly). */

export function esc(value: unknown): string {
  return String(value).replace(/[&<>"']/g, (ch) => {
    switch (ch) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '"':
        return '&quot;';
      default:
        return '&#39;';
    }
  });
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

/** Map an indicative subscore (55..165) to a 9..100% bar width. */
export function barWidth(score: number): number {
  return Math.max(9, Math.min(100, Math.round(((score - 55) / 95) * 100)));
}

/**
 * Compact bell-curve visualizer for the result sheet.
 * IQ 100 sits at the centre; the curve is the standard normal density (±3.1 SD) and the marker
 * shows where the user's score lands on the population distribution.
 */
export function bellSvg(iq: number): string {
  const centre = 112;
  const span = 32;
  const baseY = 62;
  const height = 46;
  const zMax = 3.1;
  const x = (z: number): number => centre + z * span;
  const y = (z: number): number => baseY - height * Math.exp(-0.5 * z * z);
  const f = (n: number): string => n.toFixed(1);

  let curve = '';
  const steps = 72;
  for (let i = 0; i <= steps; i++) {
    const z = -zMax + (2 * zMax * i) / steps;
    curve += `${i === 0 ? 'M' : 'L'}${f(x(z))} ${f(y(z))}`;
  }

  const markerZ = Math.max(-2.7, Math.min(2.7, (iq - 100) / 15));
  let shade = `M${f(x(-zMax))} ${baseY}L${f(x(-zMax))} ${f(y(-zMax))}`;
  const shadeSteps = 56;
  for (let i = 1; i <= shadeSteps; i++) {
    const z = -zMax + ((markerZ + zMax) * i) / shadeSteps;
    shade += `L${f(x(z))} ${f(y(z))}`;
  }
  shade += `L${f(x(markerZ))} ${baseY}Z`;

  let ticks = '';
  for (const z of [-2, -1, 0, 1, 2]) {
    const label = String(100 + z * 15);
    ticks += `<path d="M${x(z)} ${baseY}v3.5" stroke="currentColor" stroke-width="1" opacity=".45"/>`;
    ticks += `<text x="${x(z)}" y="${baseY + 14}" text-anchor="middle">${label}</text>`;
  }

  return (
    `<svg viewBox="0 0 224 82" role="img" aria-label="Bell curve with your score at IQ ${Math.round(iq)}">` +
    `<path d="${shade}" fill="#E4572E" opacity=".22"/>` +
    `<path d="${curve}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="M${f(x(-zMax))} ${baseY}H${f(x(zMax))}" stroke="currentColor" stroke-width="1.3" opacity=".28"/>` +
    ticks +
    `<path d="M${f(x(markerZ))} ${f(y(markerZ))}V${baseY}" stroke="#E4572E" stroke-width="2.2" stroke-linecap="round"/>` +
    `<circle cx="${f(x(markerZ))}" cy="${f(y(markerZ))}" r="4.4" fill="#E4572E" stroke="#FFFDF8" stroke-width="2"/>` +
    `</svg>`
  );
}
