import type { SiteVerifyResponse, Subscores } from '@iqaptcha/core';
import type { Club } from '@/lib/clubs';
import { formatDuration, formatTimestamp, iqBand, percentileLabel, subscoreWidth } from '@/lib/iq';
import { IconAlert, IconShield } from './icons';
import { ProfileBellCurve } from './ProfileBellCurve';

const SUBSCORES: Array<{
  key: keyof Subscores;
  label: string;
  note: string;
  tone: string;
}> = [
  {
    key: 'fluid_reasoning',
    label: 'Fluid reasoning',
    note: 'Inducing rules in novel matrices and sequences.',
    tone: 'bg-accent',
  },
  {
    key: 'spatial_processing',
    label: 'Spatial processing',
    note: 'Rotating asymmetric shapes and 3D cubes.',
    tone: 'bg-ink',
  },
  {
    key: 'working_memory',
    label: 'Working memory',
    note: 'Holding and transforming a flashed grid.',
    tone: 'bg-teal',
  },
  {
    key: 'processing_speed',
    label: 'Processing speed',
    note: 'Accuracy weighted against strict item budgets.',
    tone: 'bg-gold',
  },
];

function Stat({ label, value, hint, tone = 'plain' }: { label: string; value: string; hint?: string; tone?: 'plain' | 'pass' | 'warn' | 'muted' }) {
  const valueTone =
    tone === 'pass' ? 'text-teal' : tone === 'warn' ? 'text-[#8A5B10]' : tone === 'muted' ? 'text-ink/30' : 'text-ink';
  return (
    <div className="rounded-xl border border-ink/[.08] bg-white/55 px-3 py-2.5">
      <p className="font-mono text-[9.5px] font-medium uppercase tracking-[0.13em] text-ink/40">{label}</p>
      <p className={`num-mono mt-1 text-[16px] font-semibold tracking-[-0.02em] ${valueTone}`}>
        {value}
        {hint ? <span className="ml-1 text-[11px] font-normal text-ink/40">{hint}</span> : null}
      </p>
    </div>
  );
}

/**
 * "Your cognitive profile" panel. Driven exclusively by the server-verified siteverify payload,
 * so it can never show a score that the host backend has not accepted.
 */
export function CognitiveProfile({ verification, club }: { verification: SiteVerifyResponse | null; club: Club }) {
  const valid = Boolean(
    verification &&
      verification.success &&
      verification.iq_score !== null &&
      verification.percentile !== null &&
      verification.subscores !== null &&
      verification.confidence_interval !== null,
  );
  const v = valid ? (verification as SiteVerifyResponse) : null;
  const subs = v?.subscores ?? null;
  const iq = v?.iq_score ?? null;
  const ci = v?.confidence_interval ?? null;
  const band = iq !== null ? iqBand(iq) : null;
  const passed = Boolean(v?.passed_threshold);
  const flags = v?.integrity_flags ?? [];
  const hasProfile = Boolean(v && band);

  return (
    <div className="grain-card mt-6 overflow-hidden rounded-[28px] border border-ink/10 bg-cream">
      <div className="grid lg:grid-cols-[1.08fr_0.92fr]">
        {/* -------- score + bell curve -------- */}
        <div className="border-b border-ink/10 p-6 sm:p-8 lg:border-b-0 lg:border-r lg:p-10">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="eyebrow text-ink/45">Your cognitive profile</span>
            {v ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-teal/25 bg-teal/[.07] px-3 py-1 font-mono text-[10px] font-medium text-teal">
                <IconShield className="h-3.5 w-3.5" />
                token verified server-side
              </span>
            ) : (
              <span className="rounded-full border border-ink/10 px-3 py-1 font-mono text-[10px] text-ink/40">awaiting verification</span>
            )}
          </div>

          <div className="mt-7 flex flex-wrap items-end gap-x-6 gap-y-3">
            <div
              className="font-display text-[6.2rem] font-semibold leading-[0.78] tracking-[-0.055em] text-ink sm:text-[7.5rem]"
              style={{ fontVariationSettings: '"SOFT" 40, "WONK" 0' }}
            >
              {iq !== null ? iq : <span className="text-ink/15">—</span>}
            </div>
            <div className="pb-1.5">
              {v && band ? (
                <>
                  <p className="font-display text-[25px] italic leading-none text-ink/85">{band.label}</p>
                  <p className="mt-2.5 max-w-[27ch] text-[13.5px] leading-relaxed text-ink/55">
                    <span className="font-medium text-ink/75">{percentileLabel(v.percentile ?? 0)}.</span> {band.note}
                  </p>
                </>
              ) : (
                <>
                  <p className="font-display text-[25px] italic leading-none text-ink/30">Not measured yet</p>
                  <p className="mt-2.5 max-w-[30ch] text-[13.5px] leading-relaxed text-ink/50">
                    Verify with the widget above. This panel fills in from the signed <span className="num-mono text-[12px]">siteverify</span> response, not from the browser.
                  </p>
                </>
              )}
            </div>
          </div>

          <div className="mt-7 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <Stat label="Percentile" value={v && v.percentile !== null ? v.percentile.toFixed(1) : '—'} />
            <Stat label="95% interval" value={ci ? `${ci.lower}–${ci.upper}` : '—'} />
            <Stat label="SEM" value={ci ? `±${ci.margin}` : '—'} hint={ci ? `±${ci.sem} SD` : undefined} />
            <Stat
              label={`Gate · IQ ${club.minIq}+`}
              value={v ? (passed ? 'Passed' : 'Not met') : '—'}
              tone={v ? (passed ? 'pass' : 'warn') : 'muted'}
            />
          </div>

          <ProfileBellCurve iq={iq} gate={club.minIq} passed={passed} />

          <p className="mt-3 font-mono text-[9.5px] uppercase tracking-[0.14em] text-ink/35">
            Population model · mean 100 · SD 15 · shaded area = your percentile
          </p>
          {!hasProfile && (
            <p className="sr-only">No verified result yet. Complete the widget above to populate your IQ, percentile and subscores.</p>
          )}
        </div>

        {/* -------- subscores + integrity -------- */}
        <div className="flex flex-col bg-[#F7F1E7] p-6 sm:p-8 lg:p-10">
          <div className="flex items-center justify-between gap-3">
            <span className="eyebrow text-ink/45">Indicative subscores</span>
            <span className="font-mono text-[10px] text-ink/35">1–3 items each</span>
          </div>

          <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
            {SUBSCORES.map((s) => {
              const val = subs ? subs[s.key] : null;
              return (
                <div key={s.key} className="rounded-2xl border border-ink/[.08] bg-cream/85 p-4">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[13px] font-semibold tracking-[-0.01em] text-ink">{s.label}</span>
                    <span className="num-mono text-[15px] font-semibold text-ink">{val ?? '—'}</span>
                  </div>
                  <div className="relative mt-3 h-[5px] overflow-hidden rounded-full bg-ink/[.08]">
                    <div
                      className={`h-full rounded-full transition-[width] duration-700 ease-out ${s.tone}`}
                      style={{ width: val !== null ? `${subscoreWidth(val)}%` : '0%' }}
                    />
                    <span className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-cream/70" aria-hidden="true" />
                  </div>
                  <p className="mt-2.5 text-[12px] leading-[1.5] text-ink/50">{s.note}</p>
                </div>
              );
            })}
          </div>

          <div className="mt-4 flex items-start gap-3 rounded-2xl border border-ink/[.08] bg-cream/70 p-4">
            <span
              className={`grid h-8 w-8 flex-none place-items-center rounded-full ${
                v ? (flags.length ? 'bg-gold/25 text-[#74500F]' : 'bg-teal/10 text-teal') : 'bg-ink/[.06] text-ink/35'
              }`}
            >
              {v && flags.length ? <IconAlert className="h-4 w-4" /> : <IconShield className="h-4 w-4" />}
            </span>
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-ink">
                {v ? (flags.length ? 'Integrity passed with notes' : 'Integrity passed') : 'Integrity checks'}
              </p>
              <p className="mt-0.5 text-[12.5px] leading-relaxed text-ink/55">
                {v
                  ? flags.length
                    ? `Recorded soft flags: ${flags.join(', ')}. No second strike was raised.`
                    : 'No focus loss, rapid-response or synthetic-input anomalies were recorded.'
                  : 'Focus loss, impossibly fast responses and synthetic input are flagged or invalidated on the server.'}
              </p>
              {v && (
                <p className="mt-1.5 font-mono text-[10px] text-ink/35">
                  {v.items_administered} items · {formatDuration(v.duration_ms)} · {formatTimestamp(v.challenge_ts)}
                </p>
              )}
            </div>
          </div>

          <p className="mt-4 text-[11.5px] leading-relaxed text-ink/45">
            A speeded screening estimate of fluid and visual reasoning — not a clinical IQ assessment. Subscores draw on only one to three items
            and shrink toward the mean, so read them as hints rather than diagnoses. The 95% interval is typically ±13 to ±18 points.
          </p>
        </div>
      </div>
    </div>
  );
}
