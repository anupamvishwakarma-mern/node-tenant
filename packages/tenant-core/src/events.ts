import type { TenantEventMap, TenantEventName, TenantEventListener } from './types.js';

export class TenantEventEmitter {
  private listeners = new Map<string, Array<TenantEventListener<TenantEventName>>>();

  on<K extends TenantEventName>(event: K, listener: TenantEventListener<K>): this {
    const bucket = this.listeners.get(event) ?? [];
    bucket.push(listener as TenantEventListener<TenantEventName>);
    this.listeners.set(event, bucket);
    return this;
  }

  off<K extends TenantEventName>(event: K, listener: TenantEventListener<K>): this {
    const bucket = this.listeners.get(event);
    if (!bucket) return this;
    const idx = bucket.indexOf(listener as TenantEventListener<TenantEventName>);
    if (idx !== -1) bucket.splice(idx, 1);
    return this;
  }

  emit<K extends TenantEventName>(event: K, payload: TenantEventMap[K]): void {
    const bucket = this.listeners.get(event);
    if (!bucket) return;
    // A copy: once() removes itself while we loop. async: a listener that throws must not fail the caller.
    for (const listener of [...bucket]) {
      void (async () => (listener as TenantEventListener<K>)(payload))().catch((err: unknown) => {
        console.error(`[tenant-core] Event listener error (${event}):`, err);
      });
    }
  }

  once<K extends TenantEventName>(event: K, listener: TenantEventListener<K>): this {
    const wrapper: TenantEventListener<K> = (payload) => {
      this.off(event, wrapper);
      return listener(payload);
    };
    return this.on(event, wrapper);
  }
}
