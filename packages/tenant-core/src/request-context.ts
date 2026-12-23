import type { TenantContext } from './types.js';
import { TenantContextManager } from './context.js';

type Listener = ((...args: unknown[]) => unknown) & { listener?: unknown };
type AddListener = (this: unknown, event: unknown, listener: Listener) => unknown;

const PATCHED = Symbol('node-tenant.request');

/** Run the listener with the tenant that was active when it was added. */
function bound(listener: Listener): Listener {
  const ctx = TenantContextManager.current();
  if (!ctx || typeof listener !== 'function') return listener;
  const wrapped: Listener = function (this: unknown, ...args) {
    return TenantContextManager.run(ctx, () => listener.apply(this, args));
  };
  wrapped.listener = listener; // removeListener(event, listener) looks here
  return wrapped;
}

/**
 * Run the rest of an HTTP request (`next`) inside the tenant context, including
 * code that is called from the request's own events.
 *
 * The body arrives on the socket, and the socket is older than the context. So 'data' and 'end'
 * listeners run WITHOUT the tenant, and upload middleware (multer, busboy) calls `next()` from there.
 */
export function runRequestInContext(req: unknown, ctx: TenantContext, next: () => void): void {
  const target = req as (Record<PropertyKey, unknown> & { removeListener: AddListener }) | null | undefined;
  if (target && typeof target['on'] === 'function' && typeof target['removeListener'] === 'function' && !target[PATCHED]) {
    const define = (name: PropertyKey, value: unknown) =>
      Object.defineProperty(target, name, { configurable: true, writable: true, enumerable: false, value });
    define(PATCHED, true);
    for (const [name, once] of [['on', 'once'], ['addListener', undefined], ['prependListener', 'prependOnceListener']] as const) {
      const add = target[name] as AddListener | undefined;
      if (typeof add !== 'function') continue;
      define(name, function (this: unknown, event: unknown, listener: Listener) {
        return add.call(this, event, bound(listener));
      });
      if (!once) continue;
      const original = target[once] as AddListener;
      define(once, function (this: unknown, event: unknown, listener: Listener) {
        if (typeof listener !== 'function') return original.call(this, event, listener);
        const run = bound(listener);
        const single: Listener = function (this: unknown, ...args) {
          target.removeListener(event, single);
          return run.apply(this, args);
        };
        single.listener = listener;
        return add.call(this, event, single);
      });
    }
  }
  TenantContextManager.run(ctx, next);
}
