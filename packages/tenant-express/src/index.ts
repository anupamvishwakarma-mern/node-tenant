import type { Request, Response, NextFunction, RequestHandler } from 'express';
import {
  TenantContextManager,
  TenantManager,
  type TenantResolverFn,
  type TenantPlugin,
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
 * Usage:
 *   app.use(tenantMiddleware({ manager, resolver: subdomainResolver(manager.storage) }))
 */
export function tenantMiddleware(options: TenantMiddlewareOptions): RequestHandler {
  const { manager, resolver, required = true } = options;

  return async (req, res, next) => {
    try {
      const result = await resolver(req);

      if (!result) {
        if (required) {
          if (options.onNotFound) {
            return options.onNotFound(req, res, next);
          }
          res.status(401).json({ error: 'Tenant not found' });
          return;
        }
        return next();
      }

      const tenant = await manager.getTenant(result.tenantId);
      if (!tenant) {
        if (required) {
          res.status(401).json({ error: 'Tenant not found' });
          return;
        }
        return next();
      }

      if (tenant.status !== 'active') {
        res.status(403).json({ error: `Tenant is ${tenant.status}` });
        return;
      }

      const ctx = {
        id: tenant.id,
        slug: tenant.slug,
        strategy: tenant.strategy,
        organizationId: tenant.organizationId,
        config: tenant.config,
      };

      for (const plugin of (manager as any).plugins as TenantPlugin[]) {
        await plugin.onTenantResolved?.(ctx);
      }

      manager.emit('tenant.resolved', ctx);

      TenantContextManager.run(ctx, () => next());
    } catch (err) {
      next(err);
    }
  };
}

/**
 * Get the current tenant context inside an Express handler.
 * Must be used after tenantMiddleware().
 */
export function getCurrentTenant() {
  return TenantContextManager.currentOrThrow();
}

export { subdomainResolver, domainResolver, pathResolver, headerResolver, chainResolvers } from '@node-tenant/tenant-core';
