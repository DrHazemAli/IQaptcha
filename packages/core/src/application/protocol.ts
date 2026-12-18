import type { IntegrityFlag, IntegrityStatus } from '../domain/integrity';
import type { ConfidenceInterval, Subscores } from '../domain/scoring';
import type { PuzzleType } from '../domain/puzzles/types';

/** Site registration (one site key + one server-side secret key). */
export interface SiteConfig {
  /** Public key embedded in the widget (safe to ship to browsers). */
  siteKey: string;
  /** Private key used by the host backend in /siteverify. Never ship to browsers. */
  secretKey: string;
  /** Display name (shown in the widget and returned by siteverify). */
  name: string;
  /** Minimum verified IQ required for passed_threshold = true. */
  minIq: number;
}

/** Puzzle payload sent to the widget. Contains no answers, rule metadata, or item parameters. */
export interface ClientItem {
  id: string;
  type: PuzzleType;
  tier: number;
  /** 1-based position in this session. */
  number: number;
  /** Hard maximum items in a session (7). */
  max_items: number;
  /** Strict per-item budget in milliseconds (includes the memory flash). */
  budget_ms: number;
  /** Memory items only: how long the flash stimulus stays visible. */
  flash_ms?: number;
  instruction: string;
  stem_svg: string;
  /** Four option SVGs in display order. The key is never included. */
  options: string[];
}

export interface SessionStartRequest {
  site_key: string;
}

export interface SessionStartResponse {
  session_id: string;
  session_token: string;
  site: {
    site_key: string;
    name: string;
    min_iq: number;
  };
  config: {
    min_items: number;
    max_items: number;
    result_ttl_seconds: number;
  };
  item: ClientItem;
}

/**
 * Cumulative, widget-maintained telemetry counters. They are client-attested secondary signals;
 * grading and rapid-response detection rely on server-measured latency instead.
 */
export interface TelemetryInput {
  /** Number of deduplicated window-blur / hidden-tab leave events so far. */
  leave_events?: number;
  /** Number of untrusted (synthetic) input events observed so far. */
  synthetic_events?: number;
  /** Cumulative human input counts (informational). */
  pointer_events?: number;
  key_events?: number;
  touch_events?: number;
}

export interface AnswerRequest {
  session_token: string;
  item_id: string;
  /** Selected option index 0..3; null means the timer expired or the widget aborted. */
  answer_index: number | null;
  /** Client-measured response time (untrusted; kept for diagnostics only). */
  response_time_ms?: number;
  telemetry?: TelemetryInput;
}

export interface WidgetResult {
  integrity: IntegrityStatus;
  integrity_flags: IntegrityFlag[];
  iq_score: number | null;
  percentile: number | null;
  confidence_interval: ConfidenceInterval | null;
  subscores: Subscores | null;
  min_iq: number;
  passed_threshold: boolean;
  items_administered: number;
  duration_ms: number;
}

export type AnswerResponse =
  | {
      done: false;
      session_token: string;
      item: ClientItem;
      progress: { answered: number; max_items: number };
    }
  | {
      done: true;
      /** Signed result token (also issued for integrity failures, which siteverify rejects). */
      token: string;
      result: WidgetResult;
    };

export interface SiteVerifyRequest {
  secret: string;
  response: string;
}

export interface SiteVerifyResponse {
  /** Token valid, unused, bound to this site, and integrity checks passed. */
  success: boolean;
  /** success && iq_score >= the site's configured min_iq. */
  passed_threshold: boolean;
  iq_score: number | null;
  percentile: number | null;
  confidence_interval: ConfidenceInterval | null;
  subscores: Subscores | null;
  integrity: IntegrityStatus | 'unknown';
  integrity_flags: string[];
  min_iq: number | null;
  site_key: string | null;
  site_name: string | null;
  /** ISO-8601 timestamp of when the session was scored. */
  challenge_ts: string | null;
  items_administered: number | null;
  duration_ms: number | null;
  error_codes: string[];
}

/** Wire-level error body returned with non-2xx responses. */
export interface ApiErrorBody {
  error: string;
  message: string;
}
