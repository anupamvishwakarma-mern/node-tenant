import { createHmac, randomBytes } from 'node:crypto';
import type { CompiledFilter } from './types.js';

/**
 * Hash a filter value for the audit log (S9): HMAC-SHA256, 16 hex chars.
 * Same value + same key → same hash, so you can still spot repeated queries,
 * but the log never holds the value in clear text.
 * The default key is random per process; pass `auditHashKey` to compare across restarts.
 */
export function createValueHasher(key?: string): (value: CompiledFilter['value']) => string {
  const secret = key ?? randomBytes(32).toString('hex');
  return (value) => {
    const text = JSON.stringify(value instanceof Date ? value.toISOString() : value);
    return `hmac:${createHmac('sha256', secret).update(text).digest('hex').slice(0, 16)}`;
  };
}

/** In-memory sliding-window counter. One instance per process (see docs for multi-instance). */
export class RateLimiter {
  private readonly hits = new Map<string, number[]>();

  /** Record a hit; returns false when the key is over `max` in the last `windowMs`. */
  take(key: string, max: number, windowMs: number, now = Date.now()): boolean {
    const list = (this.hits.get(key) ?? []).filter((t) => t > now - windowMs);
    if (list.length >= max) {
      this.hits.set(key, list);
      return false;
    }
    list.push(now);
    this.hits.set(key, list);
    if (this.hits.size > 10_000) this.sweep(now, windowMs);
    return true;
  }

  private sweep(now: number, windowMs: number): void {
    for (const [k, list] of this.hits) {
      if (!list.some((t) => t > now - windowMs)) this.hits.delete(k);
    }
  }
}
