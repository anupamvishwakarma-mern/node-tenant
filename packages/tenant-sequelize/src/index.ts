import type { ModelStatic, Model, FindOptions, CreateOptions } from 'sequelize';
import { TenantContextManager, type TenantStrategy } from '@node-tenant/tenant-core';

export interface TenantSequelizeOptions {
  strategyOverrides?: Record<string, TenantStrategy>;
  tenantIdField?: string;
}

/**
 * Returns a Sequelize Model class scoped to the current tenant.
 * For 'tenantId' strategy, wraps findAll/findOne/create to inject tenantId.
 *
 * Usage:
 *   const User = useTenantModel(UserModel);
 *   const users = await User.findAll(); // WHERE tenant_id = ?
 */
export function useTenantModel<T extends Model>(
  ModelClass: ModelStatic<T>,
  options: TenantSequelizeOptions = {},
): ModelStatic<T> {
  const ctx = TenantContextManager.currentOrThrow();
  const strategy = options.strategyOverrides?.[ctx.id] ?? ctx.strategy;
  const tenantIdField = options.tenantIdField ?? 'tenantId';

  if (strategy !== 'tenantId') return ModelClass;

  return new Proxy(ModelClass, {
    get(target, prop) {
      if (prop === 'findAll') {
        return (opts: FindOptions = {}) =>
          target.findAll({
            ...opts,
            where: { [tenantIdField]: ctx.id, ...(opts.where ?? {}) } as any,
          });
      }
      if (prop === 'findOne') {
        return (opts: FindOptions = {}) =>
          target.findOne({
            ...opts,
            where: { [tenantIdField]: ctx.id, ...(opts.where ?? {}) } as any,
          });
      }
      if (prop === 'create') {
        return (values: any = {}, opts?: CreateOptions) =>
          target.create({ ...values, [tenantIdField]: ctx.id }, opts);
      }
      if (prop === 'count') {
        return (opts: FindOptions = {}) =>
          target.count({
            ...opts,
            where: { [tenantIdField]: ctx.id, ...(opts.where ?? {}) } as any,
          });
      }
      const val = (target as any)[prop];
      return typeof val === 'function' ? val.bind(target) : val;
    },
  }) as ModelStatic<T>;
}
