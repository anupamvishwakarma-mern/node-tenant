import type { StorageAdapter, TenantResolverFn, TenantResolutionResult } from './types.js';

// ─── Built-in resolvers ───────────────────────────────────────────────────────

export type HttpLikeRequest = {
  /** Express: the URL before a mounted router removed its part. */
  originalUrl?: string;
  hostname?: string;
  headers?: Record<string, string | string[] | undefined>;
  url?: string;
  path?: string;
};

/** Host names are not case-sensitive. Lower case, without the port and without a final dot. */
function requestHost(req: HttpLikeRequest): string | null {
  const host = req.hostname ?? req.headers?.['host'];
  if (!host || typeof host !== 'string') return null;
  return host.toLowerCase().replace(/:\d*$/, '').replace(/\.$/, '') || null;
}

/**
 * Resolves tenant from subdomain: acme.example.com → slug "acme"
 *
 * Without `baseDomain`, the first label of ANY host counts (acme.attacker.example is "acme").
 * With `baseDomain: 'example.com'`, only `<slug>.example.com` matches.
 */
export function subdomainResolver(
  storage: StorageAdapter,
  options: { baseDomain?: string } = {},
): TenantResolverFn<HttpLikeRequest> {
  const suffix = options.baseDomain ? `.${options.baseDomain.toLowerCase().replace(/^\.|\.$/g, '')}` : undefined;
  return async (req) => {
    const host = requestHost(req);
    const subdomain = !suffix ? host?.split('.')[0] : host?.endsWith(suffix) ? host.slice(0, -suffix.length) : undefined;
    if (!subdomain || (suffix && subdomain.includes('.'))) return null;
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
    const host = requestHost(req);
    if (!host) return null;
    const domain = await storage.getDomainByHost(host);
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
    // originalUrl: in a mounted Express router `url` has lost its first part, which may be the tenant.
    const url = req.originalUrl ?? req.url ?? req.path ?? '';
    // without the query string: /acme?page=2 is the tenant "acme"
    const segments = (url.split(/[?#]/)[0] ?? '').split('/').filter(Boolean);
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
