import { clamp } from '@/lib/iq';

interface ProfileBellCurveProps {
  /** Measured IQ, or null when no verified profile exists yet. */
  iq: number | null;
  /** The site's configured IQ gate. */
  gate: number;
  /** Whether the gate was passed (affects the gate tag tint). */
  passed?: boolean;
}

const X0 = 46;
const X1 = 614;
const BASE = 178;
const PEAK = 46;
const CURVE_STEPS = 140;

function zToX(z: number): number {
  return X0 + ((z + 3) / 6) * (X1 - X0);
}
function yAt(z: number): number {
  return BASE - (BASE - PEAK) * Math.exp(-0.5 * z * z);
}
function f(n: number): string {
  return n.toFixed(1);
}

const TICKS = [70, 85, 100, 115, 130, 145];

/**
 * Population bell curve (standard normal density on the IQ 55–145 axis) with the 95% CI band,
 * the user's measured position, and the site's configured IQ gate.
 */
export function ProfileBellCurve({ iq, gate, passed = false }: ProfileBellCurveProps) {
  const hasProfile = iq !== null && Number.isFinite(iq);

  let curve = '';
  for (let i = 0; i <= CURVE_STEPS; i++) {
    const z = -3 + (6 * i) / CURVE_STEPS;
    curve += `${i === 0 ? 'M' : 'L'}${f(zToX(z))} ${f(yAt(z))}`;
  }

  const gateZ = clamp((gate - 100) / 15, -2.92, 2.92);
  const gateX = zToX(gateZ);

  let userZ = 0;
  let userX = 0;
  let userY = BASE;
  let shade = '';
  if (hasProfile) {
    userZ = clamp((iq - 100) / 15, -2.92, 2.92);
    userX = zToX(userZ);
    userY = yAt(userZ);
    shade = `M${f(zToX(-3))} ${BASE}L${f(zToX(-3))} ${f(yAt(-3))}`;
    const SHADE_STEPS = 70;
    for (let i = 1; i <= SHADE_STEPS; i++) {
      const z = -3 + ((userZ + 3) * i) / SHADE_STEPS;
      shade += `L${f(zToX(z))} ${f(yAt(z))}`;
    }
    shade += `L${f(userX)} ${BASE}Z`;
  }

  const markerText = hasProfile ? `YOU · IQ ${Math.round(iq)}` : '';
  const markerW = markerText ? markerText.length * 7.4 + 22 : 0;
  const markerX = clamp(userX - markerW / 2, 8, 660 - markerW - 8);
  const markerY = Math.max(6, userY - 40);

  const gateText = `${gate} gate`;
  const gateW = gateText.length * 6.9 + 22;
  const gateTagX = clamp(gateX - gateW / 2, 8, 660 - gateW - 8);

  const ariaLabel = hasProfile
    ? `Bell curve of IQ across the population. Your score, IQ ${Math.round(iq)}, is marked at the ${Math.round(100 * normalCdf(userZ))}th percentile. The site gate of IQ ${gate} is ${passed ? 'passed' : 'not met'}.`
    : `Bell curve of IQ across the population, with the site gate at IQ ${gate} marked.`;

  return (
    <svg viewBox="0 0 660 246" className="mt-7 block h-auto w-full overflow-visible" role="img" aria-label={ariaLabel}>
      {/* baseline */}
      <path d={`M${X0 - 8} ${BASE}H${X1 + 8}`} stroke="#171A1F" strokeOpacity="0.18" strokeWidth="1.4" strokeLinecap="round" />

      {/* shaded area to the left of the user's score */}
      {hasProfile && <path d={shade} fill="#E4572E" fillOpacity="0.16" />}

      {/* density curve */}
      <path d={curve} fill="none" stroke="#171A1F" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />

      {/* axis ticks */}
      {TICKS.map((iqTick) => {
        const x = zToX((iqTick - 100) / 15);
        return (
          <g key={iqTick}>
            <path d={`M${f(x)} ${BASE}v6`} stroke="#171A1F" strokeOpacity="0.35" strokeWidth="1.4" />
            <text x={f(x)} y={BASE + 24} textAnchor="middle" fill="#171A1F" fillOpacity="0.5" className="num-mono bell-tick">
              {iqTick}
            </text>
          </g>
        );
      })}

      {/* gate line + tag */}
      <path d={`M${f(gateX)} 26V${BASE}`} stroke="#B47A12" strokeWidth="1.7" strokeDasharray="5 6" strokeLinecap="round" />
      <g>
        <rect x={f(gateTagX)} y={BASE + 36} width={f(gateW)} height="23" rx="7" fill={passed ? '#DDF1EC' : '#F6E9D2'} stroke={passed ? '#8AC7BE' : '#E0BF85'} strokeWidth="1" />
        <text x={f(gateTagX + gateW / 2)} y={BASE + 51.5} textAnchor="middle" fontWeight="600" fill={passed ? '#0F5B57' : '#74500F'} className="num-mono bell-gate">
          {gateText}
        </text>
      </g>

      {hasProfile ? (
        <g>
          {/* marker line + dot */}
          <path d={`M${f(userX)} ${f(userY)}V${BASE}`} stroke="#E4572E" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx={f(userX)} cy={f(userY)} r="6.2" fill="#E4572E" stroke="#FBF8F2" strokeWidth="2.6" />
          {/* floating label */}
          <rect x={f(markerX)} y={f(markerY)} width={f(markerW)} height="25" rx="8" fill="#171A1F" />
          <path d={`M${f(userX - 5)} ${f(markerY + 25)}L${f(userX)} ${f(markerY + 31)}L${f(userX + 5)} ${f(markerY + 25)}Z`} fill="#171A1F" />
          <text x={f(markerX + markerW / 2)} y={f(markerY + 16.5)} textAnchor="middle" fontWeight="600" fill="#FFFDF8" className="num-mono bell-marker">
            {markerText}
          </text>
        </g>
      ) : (
        <text x="330" y="122" textAnchor="middle" fill="#171A1F" fillOpacity="0.38" className="bell-placeholder">
          Your curve appears here once a token is verified.
        </text>
      )}
    </svg>
  );
}

/** Standard normal CDF (Abramowitz & Stegun 7.1.26) for the accessible label. */
function normalCdf(z: number): number {
  const sign = z < 0 ? -1 : 1;
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t) * Math.exp(-x * x);
  return 0.5 * (1 + sign * y);
}
