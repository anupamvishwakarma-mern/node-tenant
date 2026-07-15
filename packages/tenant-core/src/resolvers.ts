import type { StorageAdapter, TenantResolverFn, TenantResolutionResult } from './types.js';

// ─── Built-in resolvers ───────────────────────────────────────────────────────

export type HttpLikeRequest = {
  hostname?: string;
  headers?: Record<string, string | string[] | undefined>;
  url?: string;
  path?: string;
};

/**
 * Resolves tenant from subdomain: acme.example.com → slug "acme"
 */
export function subdomainResolver(
  storage: StorageAdapter,
): TenantResolverFn<HttpLikeRequest> {
  return async (req) => {
    const hostname = req.hostname ?? req.headers?.['host'];
    if (!hostname || typeof hostname !== 'string') return null;
    const subdomain = hostname.split('.')[0];
    if (!subdomain) return null;
    const tenant = await storage.getTenantBySlug(subdomain);
    return tenant ? { tenantId: tenant.id, strategy: tenant.strategy } : null;
  };
}

/**
 * Resolves tenant from full domain mapping stored in DB.
 */
export function domainResolver(
  storage: StorageAdapter,
): TenantResolverFn<HttpLikeRequest> {
  return async (req) => {
    const host = req.hostname ?? req.headers?.['host'];
    if (!host || typeof host !== 'string') return null;
    const domain = await storage.getDomainByHost(host.split(':')[0] ?? host);
    return domain ? { tenantId: domain.tenantId } : null;
  };
}

/**
 * Resolves tenant from URL path: /acme/... → slug "acme"
 */
export function pathResolver(
  storage: StorageAdapter,
  position = 1,
): TenantResolverFn<HttpLikeRequest> {
  return async (req) => {
    const url = req.url ?? req.path ?? '';
    const segments = url.split('/').filter(Boolean);
    const slug = segments[position - 1];
    if (!slug) return null;
    const tenant = await storage.getTenantBySlug(slug);
    return tenant ? { tenantId: tenant.id, strategy: tenant.strategy } : null;
  };
}

/**
 * Resolves tenant from X-Tenant-ID header.
 */
export function headerResolver(
  storage: StorageAdapter,
  headerName = 'x-tenant-id',
): TenantResolverFn<HttpLikeRequest> {
  return async (req) => {
    const value = req.headers?.[headerName.toLowerCase()];
    const raw = Array.isArray(value) ? value[0] : value;
    if (!raw) return null;
    const tenant = await storage.getTenant(raw) ?? await storage.getTenantBySlug(raw);
    return tenant ? { tenantId: tenant.id, strategy: tenant.strategy } : null;
  };
}

/**
 * Chain multiple resolvers, returning the first successful result.
 */
export function chainResolvers<TReq>(
  ...resolvers: Array<TenantResolverFn<TReq>>
): TenantResolverFn<TReq> {
  return async (req) => {
    for (const resolver of resolvers) {
      const result = await resolver(req);
      if (result) return result;
    }
    return null;
  };
}

// ─── Resolution result ────────────────────────────────────────────────────────

export type { TenantResolutionResult };
