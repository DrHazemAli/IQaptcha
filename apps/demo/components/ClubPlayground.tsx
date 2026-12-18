'use client';

import { useEffect, useRef, useState } from 'react';
import type { SiteVerifyResponse } from '@iqaptcha/core';
import { CLUBS, DEFAULT_CLUB_ID, getClub, type Club } from '@/lib/clubs';
import { percentileLabel } from '@/lib/iq';
import { CognitiveProfile } from './CognitiveProfile';
import { IconAlert, IconArrowRight, IconCheck, IconCheckCircle, IconLock, IconShield } from './icons';

const API_BASE = (process.env.NEXT_PUBLIC_IQAPTCHA_API_URL ?? 'http://localhost:8787').replace(/\/+$/, '');
const WIDGET_SRC = `${API_BASE}/widget.js`;

// ---------------------------------------------------------------------------
// Widget script loader (cached across remounts)
// ---------------------------------------------------------------------------

let widgetScriptPromise: Promise<void> | null = null;

function loadWidgetScript(src: string): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (customElements.get('iq-captcha')) return Promise.resolve();
  if (widgetScriptPromise) return widgetScriptPromise;

  widgetScriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-iqaptcha-widget="true"]');
    const script = existing ?? document.createElement('script');
    script.src = src;
    script.async = true;
    script.dataset.iqaptchaWidget = 'true';
    script.addEventListener(
      'load',
      () => {
        customElements
          .whenDefined('iq-captcha')
          .then(() => resolve())
          .catch(() => reject(new Error('The widget script loaded, but <iq-captcha> was not registered.')));
      },
      { once: true },
    );
    script.addEventListener(
      'error',
      () => {
        widgetScriptPromise = null;
        script.remove();
        reject(new Error(`Could not load ${src}. Start the API server (bun run dev:server) and try again.`));
      },
      { once: true },
    );
    if (!existing) document.head.appendChild(script);
  });
  return widgetScriptPromise;
}

// ---------------------------------------------------------------------------
// Local state types
// ---------------------------------------------------------------------------

type WidgetStatus = 'loading' | 'ready' | 'error';
type PipelineStatus = 'todo' | 'active' | 'done' | 'warn' | 'failed';

type VerifyState =
  | { status: 'idle' }
  | { status: 'verifying' }
  | { status: 'verified'; verification: SiteVerifyResponse }
  | { status: 'error'; stage: 'widget' | 'host'; message: string };

interface VerifyRouteResponse {
  ok?: boolean;
  verification?: SiteVerifyResponse;
  error?: string;
}

interface CaptchaElement extends HTMLElement {
  reset(): void;
  getResponse(): string | null;
}

// ---------------------------------------------------------------------------
// Small presentational pieces
// ---------------------------------------------------------------------------

function PipelineRow({ n, title, detail, status }: { n: number; title: string; detail: string; status: PipelineStatus }) {
  const badge =
    status === 'done'
      ? 'border-teal bg-teal text-white'
      : status === 'active'
        ? 'border-accent text-accent'
        : status === 'warn'
          ? 'border-gold bg-gold text-ink'
          : status === 'failed'
            ? 'border-accent bg-accent text-white'
            : 'border-ink/15 text-ink/35';
  return (
    <li className="flex items-start gap-3">
      <span className={`num-mono mt-0.5 grid h-6 w-6 flex-none place-items-center rounded-full border text-[10px] font-semibold ${badge}`}>
        {status === 'done' ? (
          <IconCheck className="h-3.5 w-3.5" />
        ) : status === 'active' ? (
          <span className="spin h-3 w-3 rounded-full border-2 border-accent border-t-transparent" />
        ) : status === 'failed' || status === 'warn' ? (
          '!'
        ) : (
          n
        )}
      </span>
      <div className="min-w-0">
        <p className="text-[12.5px] font-semibold leading-tight tracking-[-0.005em] text-ink">{title}</p>
        <p className="num-mono mt-1 break-words text-[10.5px] leading-relaxed text-ink/50">{detail}</p>
      </div>
    </li>
  );
}

function statusLine(verify: VerifyState, club: Club): { tone: 'idle' | 'active' | 'ok' | 'warn' | 'bad'; text: string } {
  if (verify.status === 'idle') return { tone: 'idle', text: 'Gate closed — awaiting a verified token.' };
  if (verify.status === 'verifying') return { tone: 'active', text: 'Checking your signed token with the host backend…' };
  if (verify.status === 'error') {
    return {
      tone: 'bad',
      text: verify.stage === 'widget' ? 'No token was issued — the gate stays locked.' : 'The host could not verify that token — the gate stays locked.',
    };
  }
  const v = verify.verification;
  if (v.success && v.passed_threshold) return { tone: 'ok', text: 'Verified token accepted — the gate is open.' };
  if (v.success) return { tone: 'warn', text: `Verified IQ ${v.iq_score} — the host read passed_threshold: false for the ${club.minIq}+ gate.` };
  return { tone: 'bad', text: `Token rejected — ${v.error_codes[0] ?? 'verification-failed'}. The gate stays locked.` };
}

// ---------------------------------------------------------------------------
// ClubPlayground
// ---------------------------------------------------------------------------

/**
 * Host-site playground:
 *  1. mounts the real <iq-captcha> widget from the API server,
 *  2. listens for its signed-token events,
 *  3. verifies that token server-side through /api/verify (which calls siteverify with the site secret),
 *  4. unlocks the room and fills the cognitive profile purely from the verified response.
 */
export function ClubPlayground() {
  const [clubId, setClubId] = useState<string>(DEFAULT_CLUB_ID);
  const club = getClub(clubId);

  const [widgetStatus, setWidgetStatus] = useState<WidgetStatus>('loading');
  const [widgetError, setWidgetError] = useState('');
  const [scriptAttempt, setScriptAttempt] = useState(0);
  const [mountAttempt, setMountAttempt] = useState(0);

  const [verify, setVerify] = useState<VerifyState>({ status: 'idle' });
  const mountRef = useRef<HTMLDivElement | null>(null);

  // 1 — load the widget script from the API server
  useEffect(() => {
    let cancelled = false;
    setWidgetStatus('loading');
    setWidgetError('');
    loadWidgetScript(WIDGET_SRC)
      .then(() => {
        if (!cancelled) setWidgetStatus('ready');
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setWidgetError(error instanceof Error ? error.message : 'Unknown script error.');
        setWidgetStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, [scriptAttempt]);

  // 2 — mount the custom element and wire its events
  useEffect(() => {
    if (widgetStatus !== 'ready') return;
    const mount = mountRef.current;
    if (!mount) return;

    let alive = true;
    mount.innerHTML = '';
    const el = document.createElement('iq-captcha') as CaptchaElement;
    el.setAttribute('site-key', club.siteKey);
    el.setAttribute('api-base', API_BASE);
    el.setAttribute('theme', 'light');

    const verifyToken = async (token: string): Promise<void> => {
      if (!alive) return;
      setVerify({ status: 'verifying' });
      try {
        const response = await fetch('/api/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token, siteKey: club.siteKey }),
        });
        let data: VerifyRouteResponse = {};
        try {
          data = (await response.json()) as VerifyRouteResponse;
        } catch {
          /* non-JSON response */
        }
        if (!alive) return;
        if (data.ok && data.verification) {
          setVerify({ status: 'verified', verification: data.verification });
        } else {
          setVerify({ status: 'error', stage: 'host', message: data.error ?? `The host verify route returned HTTP ${response.status}.` });
        }
      } catch {
        if (!alive) return;
        setVerify({ status: 'error', stage: 'host', message: 'Could not reach this site’s /api/verify route. Check that the verify handler is running.' });
      }
    };

    const onStart = (): void => setVerify({ status: 'idle' });
    const onSuccess = (event: Event): void => {
      const detail = (event as CustomEvent<{ token?: string }>).detail;
      if (detail && typeof detail.token === 'string') void verifyToken(detail.token);
    };
    const onFail = (): void => {
      setVerify({
        status: 'error',
        stage: 'widget',
        message: 'The widget invalidated this attempt (focus loss or automation signals), so no token was issued.',
      });
    };
    const onError = (event: Event): void => {
      const detail = (event as CustomEvent<{ message?: string }>).detail;
      setVerify({ status: 'error', stage: 'widget', message: detail?.message ?? 'The widget could not start verification.' });
    };

    el.addEventListener('iqaptcha:start', onStart);
    el.addEventListener('iqaptcha:success', onSuccess);
    el.addEventListener('iqaptcha:fail', onFail);
    el.addEventListener('iqaptcha:error', onError);
    mount.appendChild(el);

    return () => {
      alive = false;
      el.removeEventListener('iqaptcha:start', onStart);
      el.removeEventListener('iqaptcha:success', onSuccess);
      el.removeEventListener('iqaptcha:fail', onFail);
      el.removeEventListener('iqaptcha:error', onError);
      el.remove();
    };
  }, [widgetStatus, club.siteKey, mountAttempt]);

  const chooseClub = (id: string): void => {
    if (id === clubId) return;
    setVerify({ status: 'idle' });
    setClubId(id);
    setMountAttempt((n) => n + 1);
  };

  const restart = (): void => {
    if (verify.status === 'verifying') return;
    setVerify({ status: 'idle' });
    setMountAttempt((n) => n + 1);
  };

  const verification = verify.status === 'verified' ? verify.verification : null;
  const unlocked = Boolean(verification && verification.success && verification.passed_threshold);
  const line = statusLine(verify, club);

  // pipeline states
  let s1: PipelineStatus = 'todo';
  let s2: PipelineStatus = 'todo';
  let s3: PipelineStatus = 'todo';
  if (verify.status === 'verifying') {
    s1 = 'done';
    s2 = 'active';
  } else if (verify.status === 'verified') {
    s1 = 'done';
    s2 = 'done';
    s3 = verify.verification.passed_threshold ? 'done' : 'warn';
  } else if (verify.status === 'error') {
    if (verify.stage === 'widget') {
      s1 = 'failed';
    } else {
      s1 = 'done';
      s2 = 'failed';
      s3 = 'failed';
    }
  }

  let detail1 = 'Waiting for a completed test.';
  let detail2 = 'The browser never sees your site secret.';
  let detail3 = 'passed_threshold decides the door.';
  if (verify.status === 'verifying') {
    detail1 = 'Signed token received from the widget.';
    detail2 = 'POST /api/verify → POST /api/v1/siteverify';
    detail3 = 'Waiting on the verified response.';
  } else if (verification) {
    detail1 = verification.success ? 'Signed token received and accepted.' : 'Signed token received, but rejected.';
    detail2 = verification.success
      ? 'success: true · single-use token consumed'
      : `success: false · ${verification.error_codes.join(', ') || 'invalid-token'}`;
    detail3 = verification.success
      ? `passed_threshold: ${String(verification.passed_threshold)} · min_iq: ${verification.min_iq} · iq_score: ${verification.iq_score}`
      : 'No gate decision — token was not valid.';
  } else if (verify.status === 'error') {
    if (verify.stage === 'widget') {
      detail1 = 'No token was issued.';
      detail2 = 'Skipped — nothing to verify.';
      detail3 = 'Gate stays closed.';
    } else {
      detail1 = 'Signed token received from the widget.';
      detail2 = 'Verification request failed.';
      detail3 = 'Gate stays closed.';
    }
  }

  const liveMessage =
    verify.status === 'verified'
      ? verification?.passed_threshold
        ? `Access granted. Verified IQ ${verification.iq_score} clears the ${club.minIq} threshold.`
        : `Verification complete. IQ ${verification?.iq_score ?? 'unavailable'} did not clear the ${club.minIq} threshold.`
      : verify.status === 'error'
        ? verify.message
        : verify.status === 'verifying'
          ? 'Verifying your token with the host backend.'
          : '';

  return (
    <div>
      {/* ======================= Portal card ======================= */}
      <div className="grain-card overflow-hidden rounded-[30px] border border-ink/10 bg-cream">
        <div className="grid lg:grid-cols-[1.04fr_0.96fr]">
          {/* ---------------- LEFT: host room ---------------- */}
          <div className="dot-grid-dark relative flex flex-col overflow-hidden bg-ink p-6 text-cream sm:p-8 lg:p-10">
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_80%_at_0%_0%,rgba(228,87,46,.16),transparent_55%)]" />
            <div className="relative flex h-full flex-col">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="eyebrow text-cream/45">The host site · choose a gate</span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-cream/15 px-2.5 py-1 font-mono text-[10px] text-cream/60">
                  <IconLock className="h-3 w-3" />
                  gated room
                </span>
              </div>

              {/* threshold picker */}
              <div className="mt-5 flex flex-wrap items-center gap-2" role="tablist" aria-label="Choose an IQ gate">
                {CLUBS.map((c) => {
                  const active = c.id === club.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => chooseClub(c.id)}
                      className={`num-mono rounded-full px-3.5 py-2 text-[11.5px] font-medium transition-colors duration-200 ${
                        active
                          ? 'bg-cream text-ink shadow-[0_8px_18px_-10px_rgba(0,0,0,.6)]'
                          : 'border border-cream/15 text-cream/65 hover:border-cream/40 hover:text-cream'
                      }`}
                    >
                      IQ {c.short}
                    </button>
                  );
                })}
              </div>

              {unlocked ? (
                /* -------- unlocked room -------- */
                <div className="rise-in mt-8 flex flex-1 flex-col">
                  <span className="inline-flex items-center gap-2 font-mono text-[10.5px] font-medium uppercase tracking-[0.16em] text-mint">
                    <IconCheckCircle className="h-4 w-4" />
                    Access granted · {club.name}
                  </span>
                  <h3 className="mt-4 font-display text-[clamp(2.3rem,4.4vw,3.35rem)] font-medium leading-[0.95] tracking-[-0.04em] text-cream">
                    Welcome in.
                    <span className="block italic text-[#F3B59F]">You earned the room.</span>
                  </h3>

                  <div className="mt-6 flex items-center gap-4 rounded-2xl border border-cream/10 bg-cream/[.06] p-4">
                    <div className="font-display grid h-16 w-16 flex-none place-items-center rounded-2xl bg-accent text-[30px] font-semibold leading-none tracking-[-0.04em] text-white">
                      {verification?.iq_score}
                    </div>
                    <div className="min-w-0">
                      <p className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-cream/45">Verified IQ · token accepted</p>
                      <p className="mt-1 text-[13.5px] text-cream/80">
                        {percentileLabel(verification?.percentile ?? 0)} · clears the {club.minIq}+ gate
                      </p>
                    </div>
                  </div>

                  <div className="mt-6 space-y-3">
                    {club.brief.map((item, index) => (
                      <article
                        key={item.title}
                        className="rise-in rounded-2xl border border-cream/10 bg-cream/[.045] p-4 transition-colors duration-200 hover:border-cream/20 hover:bg-cream/[.075]"
                        style={{ animationDelay: `${80 + index * 70}ms` }}
                      >
                        <span className="font-mono text-[9.5px] font-medium uppercase tracking-[0.16em] text-[#F3B59F]">{item.kicker}</span>
                        <h4 className="font-display mt-1.5 text-[20px] font-medium leading-snug tracking-[-0.01em] text-cream">{item.title}</h4>
                        <p className="mt-1.5 text-[13px] leading-relaxed text-cream/60">{item.body}</p>
                      </article>
                    ))}
                  </div>

                  <div className="mt-auto flex flex-wrap items-center gap-3 pt-7">
                    <button
                      type="button"
                      onClick={restart}
                      className="inline-flex items-center gap-2 rounded-full border border-cream/20 px-4 py-2.5 text-[12.5px] font-medium text-cream/80 transition-colors hover:border-cream/45 hover:text-cream"
                    >
                      Lock the room & try another attempt
                      <IconArrowRight className="h-3.5 w-3.5" />
                    </button>
                    <span className="text-[11.5px] text-cream/35">Picking another gate above also re-locks it.</span>
                  </div>
                </div>
              ) : (
                /* -------- locked room -------- */
                <div className="mt-8 flex flex-1 flex-col">
                  <span className="font-mono text-[10.5px] font-medium uppercase tracking-[0.16em] text-[#F3B59F]">
                    Locked · requires verified IQ {club.minIq}+
                  </span>
                  <h3 className="mt-4 font-display text-[clamp(2.5rem,5vw,3.75rem)] font-medium leading-[0.93] tracking-[-0.042em] text-cream">
                    {club.name}
                  </h3>
                  <p className="mt-4 max-w-[40ch] text-[14.5px] leading-relaxed text-cream/65">{club.room}</p>

                  {/* blurred members-only preview */}
                  <div className="relative mt-7 overflow-hidden rounded-2xl border border-cream/10 bg-cream/[.045]">
                    <div className="flex items-center justify-between gap-3 border-b border-cream/10 px-5 py-3.5">
                      <span className="font-mono text-[9.5px] font-medium uppercase tracking-[0.16em] text-cream/40">Inside the room</span>
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-cream/10 px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-cream/55">
                        <IconLock className="h-3 w-3" />
                        members only
                      </span>
                    </div>
                    <div className="relative px-5 py-4">
                      <div className="space-y-4 opacity-55 blur-[5px] select-none" aria-hidden="true">
                        {club.brief.slice(0, 2).map((item) => (
                          <div key={item.title}>
                            <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-cream/45">{item.kicker}</p>
                            <p className="font-display mt-1 text-[19px] font-medium leading-snug text-cream">{item.title}</p>
                            <p className="mt-1 line-clamp-2 text-[12.5px] leading-relaxed text-cream/60">{item.body}</p>
                          </div>
                        ))}
                      </div>
                      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink/70 via-transparent to-ink/10" />
                    </div>
                  </div>

                  <div className="mt-auto flex flex-wrap items-center gap-x-2.5 gap-y-1.5 border-t border-cream/10 pt-5 text-[12px] leading-relaxed text-cream/55">
                    <span
                      className={`h-1.5 w-1.5 flex-none rounded-full ${
                        line.tone === 'idle' ? 'bg-cream/35' : line.tone === 'active' ? 'bg-gold' : line.tone === 'warn' ? 'bg-gold' : 'bg-accent'
                      }`}
                    />
                    <span aria-live="polite">{line.text}</span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* ---------------- RIGHT: verification dock ---------------- */}
          <div className="relative flex flex-col bg-cream p-6 sm:p-8 lg:p-10">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="eyebrow text-ink/45">Step 1 · verify with IQaptcha</span>
              <span className="rounded-full border border-ink/10 bg-white/60 px-2.5 py-1 font-mono text-[10px] text-ink/45">embed · one script tag</span>
            </div>
            <h3 className="font-display mt-4 text-[clamp(1.75rem,2.8vw,2.15rem)] font-medium leading-[1.02] tracking-[-0.03em] text-ink">
              Measure IQ to enter.
            </h3>
            <p className="mt-2.5 max-w-[42ch] text-[13.5px] leading-relaxed text-ink/55">
              Five to seven adaptive visual puzzles, scored on our server with a 2PL IRT model. Finish to receive a signed, single-use token; your
              backend decides what it opens.
            </p>

            {/* widget mount */}
            <div className="mt-6 min-h-[76px] w-full max-w-[400px]">
              {widgetStatus === 'loading' && (
                <div className="flex min-h-[76px] w-full items-center gap-3 rounded-[14px] border border-ink/15 bg-white/70 px-4">
                  <span className="spin h-5 w-5 flex-none rounded-full border-2 border-ink/10 border-t-accent" />
                  <div>
                    <p className="text-[13px] font-semibold text-ink">Loading the widget…</p>
                    <p className="num-mono mt-0.5 text-[10.5px] text-ink/45">{WIDGET_SRC}</p>
                  </div>
                </div>
              )}
              {widgetStatus === 'error' && (
                <div className="w-full rounded-[14px] border border-accent/30 bg-accent/[.06] p-4">
                  <p className="text-[13px] font-semibold text-ink">The widget script didn’t load.</p>
                  <p className="mt-1 break-words font-mono text-[10.5px] leading-relaxed text-ink/55">{widgetError}</p>
                  <button
                    type="button"
                    onClick={() => {
                      widgetScriptPromise = null;
                      setScriptAttempt((n) => n + 1);
                    }}
                    className="mt-3 rounded-full bg-ink px-4 py-2 text-[12px] font-medium text-cream transition-colors hover:bg-ink/85"
                  >
                    Retry script
                  </button>
                </div>
              )}
              {/* The custom element is appended here imperatively; React never manages its children. */}
              <div ref={mountRef} className={widgetStatus === 'ready' ? 'block w-full' : 'hidden'} />
            </div>

            {/* verified banner */}
            {verification && (
              <div
                className={`rise-in mt-6 flex items-start gap-3 rounded-2xl border p-4 ${
                  verification.success && verification.passed_threshold
                    ? 'border-teal/25 bg-teal/[.06]'
                    : verification.success
                      ? 'border-[#D9A441]/45 bg-[#F8EBD3]'
                      : 'border-accent/30 bg-accent/[.06]'
                }`}
              >
                <span
                  className={`mt-0.5 grid h-7 w-7 flex-none place-items-center rounded-full ${
                    verification.success && verification.passed_threshold
                      ? 'bg-teal text-white'
                      : verification.success
                        ? 'bg-gold text-ink'
                        : 'bg-accent text-white'
                  }`}
                >
                  {verification.success && verification.passed_threshold ? (
                    <IconCheck className="h-4 w-4" />
                  ) : (
                    <IconAlert className="h-4 w-4" />
                  )}
                </span>
                <div className="min-w-0">
                  <p className="text-[13.5px] font-semibold leading-snug tracking-[-0.005em] text-ink">
                    {verification.success && verification.passed_threshold
                      ? `Access granted · ${club.name}`
                      : verification.success
                        ? `Verified IQ ${verification.iq_score} — below the ${club.minIq}+ gate`
                        : 'Token rejected by siteverify'}
                  </p>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-ink/55">
                    {verification.success && verification.passed_threshold
                      ? 'passed_threshold: true — the room on the left is unlocked.'
                      : verification.success
                        ? 'success: true, passed_threshold: false. The score is valid; the gate stays closed.'
                        : `success: false — ${verification.error_codes.join(', ') || 'verification-failed'}.`}
                  </p>
                </div>
              </div>
            )}

            {/* error callout */}
            {verify.status === 'error' && (
              <div className="rise-in mt-6 rounded-2xl border border-accent/30 bg-accent/[.06] p-4" role="alert">
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 grid h-7 w-7 flex-none place-items-center rounded-full bg-accent text-white">
                    <IconAlert className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-semibold text-ink">
                      {verify.stage === 'widget' ? 'No usable token from this attempt' : 'Host verification failed'}
                    </p>
                    <p className="mt-1 text-[12.5px] leading-relaxed text-ink/60">{verify.message}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={restart}
                  className="mt-3 rounded-full bg-ink px-4 py-2 text-[12px] font-medium text-cream transition-colors hover:bg-ink/85"
                >
                  Start over
                </button>
              </div>
            )}

            {/* pipeline */}
            <div className="mt-7 rounded-2xl border border-ink/10 bg-white/55 p-4 sm:p-5">
              <div className="flex items-center justify-between gap-3">
                <span className="font-mono text-[9.5px] font-medium uppercase tracking-[0.15em] text-ink/40">Under the hood</span>
                <span className="inline-flex items-center gap-1.5 font-mono text-[9.5px] text-ink/35">
                  <IconShield className="h-3.5 w-3.5" />
                  secret stays server-side
                </span>
              </div>
              <ol className="mt-4 space-y-3.5">
                <PipelineRow n={1} title="Widget completes a test" detail={detail1} status={s1} />
                <PipelineRow n={2} title="Host calls /api/v1/siteverify" detail={detail2} status={s2} />
                <PipelineRow n={3} title="Gate decision" detail={detail3} status={s3} />
              </ol>
              {verification && (
                <button
                  type="button"
                  onClick={restart}
                  disabled={verify.status === 'verifying'}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-ink/15 px-3.5 py-1.5 text-[11.5px] font-medium text-ink/65 transition-colors hover:border-ink/35 hover:text-ink disabled:opacity-40"
                >
                  Start over with a fresh widget
                  <IconArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <p className="mt-5 flex items-start gap-2 text-[11.5px] leading-relaxed text-ink/45">
              <IconLock className="mt-0.5 h-3.5 w-3.5 flex-none" />
              <span>
                Signed with HMAC-SHA256, bound to the site key, single-use and valid for 10 minutes. The widget never sees a site secret or an answer
                key.
              </span>
            </p>
            <p className="sr-only" role="status" aria-live="polite">
              {liveMessage}
            </p>
          </div>
        </div>
      </div>

      {/* ======================= Cognitive profile ======================= */}
      <CognitiveProfile verification={verification} club={club} />
    </div>
  );
}
