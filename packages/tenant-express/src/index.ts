import type { Request, Response, NextFunction, RequestHandler } from 'express';
import {
  TenantContextManager,
  TenantManager,
  createHttpTenantMiddleware,
  type TenantResolverFn,
} from '@node-tenant/tenant-core';

export interface TenantMiddlewareOptions {
  manager: TenantManager;
  resolver: TenantResolverFn<Request>;
  /** If true, 401 is returned when tenant cannot be resolved. Default: true */
  required?: boolean;
  /** Called when tenant resolution fails */
  onNotFound?: (req: Request, res: Response, next: NextFunction) => void;
}

/**
 * Express middleware that resolves the tenant for each request and
 * runs the rest of the middleware chain inside that tenant's context.
 *
 * Most apps don't need this: `app.use(tenant.middleware())` from
 * `createTenant()` (tenant-core) does the same thing. Use this when you
 * build the TenantManager yourself.
 *
 * Usage:
 *   app.use(tenantMiddleware({ manager, resolver: subdomainResolver(manager.storage) }))
 */
export function tenantMiddleware(options: TenantMiddlewareOptions): RequestHandler {
  const mw = createHttpTenantMiddleware<Request, Response>(options.manager, options.resolver, {
    required: options.required,
    onNotFound: options.onNotFound,
  });
  return (req, res, next) => {
    void mw(req, res, next);
  };
}

/**
 * Get the current tenant context inside an Express handler.
 * Must be used after tenantMiddleware() / tenant.middleware().
 */
export function getCurrentTenant() {
  return TenantContextManager.currentOrThrow();
}

export { subdomainResolver, domainResolver, pathResolver, headerResolver, chainResolvers } from '@node-tenant/tenant-core';
