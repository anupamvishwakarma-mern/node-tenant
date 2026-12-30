import { TenantContextManager } from './context.js';

/**
 * A cache key that always includes the CURRENT tenant, so cached data never
 * crosses tenants (also after an organization admin switches tenant):
 *
 * ```ts
 * cache.get(tenantCacheKey('dashboard', 'stats')) // "tenant:<tenant id>:dashboard:stats"
 * ```
 * Throws outside a tenant context.
 */
export function tenantCacheKey(...parts: Array<string | number>): string {
  const ctx = TenantContextManager.currentOrThrow();
  const text = parts.map((part) => {
    // An object would become "[object Object]" and undefined "undefined": two users, one cache entry.
    if (!['string', 'number', 'bigint', 'boolean'].includes(typeof part)) {
      throw new Error(`[tenant-core] tenantCacheKey() takes text and numbers, got ${part === null ? 'null' : typeof part}.`);
    }
    return String(part).replace(/%/g, '%25').replace(/:/g, '%3A'); // ('a:b') and ('a', 'b') differ
  });
  return ['tenant', ctx.id, ...text].join(':');
}
