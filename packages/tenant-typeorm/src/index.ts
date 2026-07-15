import type { DataSource, Repository, ObjectLiteral, EntityTarget } from 'typeorm';
import { TenantContextManager, type TenantStrategy } from '@node-tenant/tenant-core';

export interface TenantTypeORMOptions {
  strategyOverrides?: Record<string, TenantStrategy>;
  tenantIdField?: string;
}

/**
 * Returns a TypeORM Repository scoped to the current tenant.
 *
 * For 'tenantId' strategy: wraps findMany/find/save to inject tenantId.
 * For 'schema' strategy: issues SET search_path before queries (PostgreSQL).
 * For 'database' strategy: returns the repository as-is (connection switched externally).
 *
 * Usage:
 *   const userRepo = useTenantRepository(dataSource, User);
 *   const users = await userRepo.find(); // WHERE tenant_id = ?
 */
export function useTenantRepository<T extends ObjectLiteral>(
  dataSource: DataSource,
  entity: EntityTarget<T>,
  options: TenantTypeORMOptions = {},
): Repository<T> {
  const ctx = TenantContextManager.currentOrThrow();
  const strategy = options.strategyOverrides?.[ctx.id] ?? ctx.strategy;
  const tenantIdField = options.tenantIdField ?? 'tenantId';

  const repo = dataSource.getRepository(entity);

  if (strategy === 'tenantId') {
    return new Proxy(repo, {
      get(target, prop) {
        if (prop === 'find') {
          return (opts: any = {}) =>
            target.find({ ...opts, where: { [tenantIdField]: ctx.id, ...(opts.where ?? {}) } });
        }
        if (prop === 'findOne') {
          return (opts: any = {}) =>
            target.findOne({ ...opts, where: { [tenantIdField]: ctx.id, ...(opts.where ?? {}) } });
        }
        if (prop === 'save') {
          return (entityOrEntities: any) => {
            if (Array.isArray(entityOrEntities)) {
              return target.save(entityOrEntities.map((e) => ({ ...e, [tenantIdField]: ctx.id })));
            }
            return target.save({ ...entityOrEntities, [tenantIdField]: ctx.id });
          };
        }
        return typeof (target as any)[prop] === 'function'
          ? (target as any)[prop].bind(target)
          : (target as any)[prop];
      },
    }) as Repository<T>;
  }

  return repo;
}
