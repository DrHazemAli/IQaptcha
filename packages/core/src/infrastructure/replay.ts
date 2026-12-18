/**
 * Single-use nonce registry. The token formats stay stateless and verifiable anywhere;
 * this store only prevents replaying the same session state or result token twice.
 * Swap in a Redis/KV-backed implementation for multi-instance deployments.
 */
export interface ReplayStore {
  /** Returns true the first time a key is seen (and records it); false if already consumed and unexpired. */
  consume(key: string, expiresAtMs: number): boolean | Promise<boolean>;
}

export class MemoryReplayStore implements ReplayStore {
  private readonly seen = new Map<string, number>();
  private readonly now: () => number;
  private readonly maxEntries: number;

  constructor(options: { now?: () => number; maxEntries?: number } = {}) {
    this.now = options.now ?? (() => Date.now());
    this.maxEntries = options.maxEntries ?? 50_000;
  }

  consume(key: string, expiresAtMs: number): boolean {
    const now = this.now();
    const existing = this.seen.get(key);
    if (existing !== undefined && existing > now) return false;
    if (this.seen.size >= this.maxEntries) this.sweep(now, true);
    this.seen.set(key, Math.max(now, expiresAtMs));
    return true;
  }

  /** Number of retained entries (for tests/metrics). */
  get size(): number {
    return this.seen.size;
  }

  private sweep(now: number, aggressive: boolean): void {
    for (const [key, exp] of this.seen) {
      if (exp <= now) this.seen.delete(key);
    }
    if (aggressive && this.seen.size >= this.maxEntries) {
      // Drop the oldest quarter; Map preserves insertion order.
      const drop = Math.ceil(this.maxEntries / 4);
      let i = 0;
      for (const key of this.seen.keys()) {
        if (i++ >= drop) break;
        this.seen.delete(key);
      }
    }
  }
}
