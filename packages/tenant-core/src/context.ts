import { AsyncLocalStorage } from 'node:async_hooks';
import type { TenantContext } from './types.js';

const storage = new AsyncLocalStorage<TenantContext>();

/**
 * Run a callback within a tenant context.
 * All code inside (including async calls, DB queries, etc.) can call
 * `TenantContextManager.current()` to obtain the active tenant.
 */
export const TenantContextManager = {
  run<T>(context: TenantContext, fn: () => T): T {
    return storage.run(context, fn);
  },

  current(): TenantContext | undefined {
    return storage.getStore();
  },

  currentOrThrow(): TenantContext {
    const ctx = storage.getStore();
    if (!ctx) {
      throw new Error(
        '[tenant-core] No tenant context active. ' +
          'Ensure tenantMiddleware() wraps this code path.',
      );
    }
    return ctx;
  },
};
