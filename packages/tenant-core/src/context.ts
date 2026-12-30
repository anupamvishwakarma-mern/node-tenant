import { AsyncLocalStorage } from 'node:async_hooks';
import type { TenantContext } from './types.js';

// On globalThis: a process that loads both builds (import and require) must still have ONE context.
const shared = globalThis as { [key: symbol]: unknown };
const KEY = Symbol.for('node-tenant.context');
const storage = (shared[KEY] ??= new AsyncLocalStorage<TenantContext>()) as AsyncLocalStorage<TenantContext>;

/**
 * Run a callback within a tenant context.
 * All code inside (including async calls, DB queries, etc.) can call
 * `TenantContextManager.current()` to obtain the active tenant.
 */
export const TenantContextManager = {
  run<T>(context: TenantContext, fn: () => T): T {
    // Frozen: code in a request must not be able to move later queries to another tenant.
    return storage.run(Object.freeze(context), fn);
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
