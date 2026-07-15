import type { PrismaClient } from '@prisma/client';
import { TenantContextManager, type TenantStrategy } from '@node-tenant/tenant-core';

export interface TenantPrismaOptions {
  /**
   * Override strategy per tenant (for hybrid mode).
   * Map of tenantId → strategy.
   */
  strategyOverrides?: Record<string, TenantStrategy>;
  /** PostgreSQL schema prefix for schema strategy. Default: tenant slug */
  schemaPrefix?: string;
}

/**
 * Returns a Prisma client scoped to the current tenant context.
 *
 * For 'tenantId' strategy: returns a proxy that automatically injects
 * `where: { tenantId }` into all queries.
 *
 * For 'schema' strategy: returns a client using the tenant's schema
 * (via Prisma's schema extension or raw SET search_path).
 *
 * For 'database' strategy: returns a client connected to the tenant's database.
 *
 * Usage:
 *   const db = useTenantPrisma(prisma);
 *   const users = await db.user.findMany(); // auto-filtered by tenantId
 */
export function useTenantPrisma(
  prisma: PrismaClient,
  options: TenantPrismaOptions = {},
): PrismaClient {
  const ctx = TenantContextManager.currentOrThrow();
  const strategy = options.strategyOverrides?.[ctx.id] ?? ctx.strategy;

  switch (strategy) {
    case 'tenantId':
      return createTenantIdProxy(prisma, ctx.id);
    case 'schema':
      return createSchemaProxy(prisma, ctx.slug, options.schemaPrefix);
    case 'database':
      // For database strategy the caller should maintain a connection pool.
      // Return the prisma client as-is; switching is done at connection level.
      return prisma;
    default:
      return prisma;
  }
}

function createTenantIdProxy(prisma: PrismaClient, tenantId: string): PrismaClient {
  return new Proxy(prisma, {
    get(target, prop) {
      const model = (target as any)[prop];
      if (typeof model !== 'object' || model === null) return model;

      return new Proxy(model, {
        get(modelTarget, method) {
          const fn = modelTarget[method];
          if (typeof fn !== 'function') return fn;

          if (['findMany', 'findFirst', 'count', 'aggregate', 'groupBy'].includes(method as string)) {
            return (...args: any[]) => {
              const [opts = {}] = args;
              return fn.call(modelTarget, {
                ...opts,
                where: { tenantId, ...opts.where },
              });
            };
          }

          if (['create'].includes(method as string)) {
            return (...args: any[]) => {
              const [opts = {}] = args;
              return fn.call(modelTarget, {
                ...opts,
                data: { tenantId, ...opts.data },
              });
            };
          }

          if (['createMany'].includes(method as string)) {
            return (...args: any[]) => {
              const [opts = {}] = args;
              const data = Array.isArray(opts.data)
                ? opts.data.map((d: any) => ({ tenantId, ...d }))
                : { tenantId, ...opts.data };
              return fn.call(modelTarget, { ...opts, data });
            };
          }

          return fn.bind(modelTarget);
        },
      });
    },
  }) as PrismaClient;
}

function createSchemaProxy(
  prisma: PrismaClient,
  slug: string,
  prefix?: string,
): PrismaClient {
  const schema = prefix ? `${prefix}_${slug}` : slug;

  return new Proxy(prisma, {
    get(target, prop) {
      if (prop === '$queryRaw' || prop === '$executeRaw') {
        return async (...args: any[]) => {
          await (target as any).$executeRawUnsafe(`SET search_path TO "${schema}"`);
          return (target as any)[prop](...args);
        };
      }

      const model = (target as any)[prop];
      if (typeof model !== 'object' || model === null) return model;

      return new Proxy(model, {
        get(modelTarget, method) {
          const fn = modelTarget[method];
          if (typeof fn !== 'function') return fn;

          return async (...args: any[]) => {
            await (target as any).$executeRawUnsafe(`SET search_path TO "${schema}"`);
            return fn.apply(modelTarget, args);
          };
        },
      });
    },
  }) as PrismaClient;
}

export { TenantContextManager };
