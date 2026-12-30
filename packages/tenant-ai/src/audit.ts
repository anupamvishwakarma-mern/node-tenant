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

  /**
   * Record one hit in EVERY bucket, or in none. Returns the index of the first full bucket
   * (nothing recorded), or -1 when the hit was accepted. A refused call therefore never uses
   * up another bucket: one user over their own limit can't drain the tenant's budget.
   */
  takeAll(buckets: Array<{ key: string; max: number; windowMs: number }>, now = Date.now()): number {
    const lists = buckets.map((b) => (this.hits.get(b.key) ?? []).filter((t) => t > now - b.windowMs));
    const full = lists.findIndex((list, i) => list.length >= buckets[i]!.max);
    buckets.forEach((b, i) => {
      if (full === -1) lists[i]!.push(now);
      this.hits.set(b.key, lists[i]!);
    });
    if (this.hits.size > 10_000) this.sweep(now, Math.max(...buckets.map((b) => b.windowMs)));
    return full;
  }

  private sweep(now: number, windowMs: number): void {
    for (const [k, list] of this.hits) {
      if (!list.some((t) => t > now - windowMs)) this.hits.delete(k);
    }
  }
}
