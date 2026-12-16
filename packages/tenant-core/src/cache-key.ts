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
  return ['tenant', ctx.id, ...parts.map(String)].join(':');
}
