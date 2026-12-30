import { describe, it, expect, vi } from 'vitest';
import { createTenant } from '../setup.js';
import { createMemoryAdapter } from '../testing.js';
import { tenantCacheKey } from '../cache-key.js';
import { TenantContextManager } from '../context.js';
import { TenantEventEmitter } from '../events.js';

const kit = () => createTenant({ adapter: createMemoryAdapter() });
const context = () => ({ id: '1', slug: 'acme', strategy: 'tenantId' as const, config: {} });

describe('tenant lifecycle safety', () => {
  it('cache keys refuse objects and keep parts apart', () => {
    TenantContextManager.run(context(), () => {
      expect(() => tenantCacheKey('user', { id: 1 } as never)).toThrow(/text and numbers/);
      expect(() => tenantCacheKey('user', undefined as never)).toThrow(/text and numbers/);
      expect(tenantCacheKey('a:b')).not.toBe(tenantCacheKey('a', 'b'));
    });
  });

  it('the context can not be changed from inside a request', () => {
    TenantContextManager.run(context(), () => {
      expect(() => { TenantContextManager.current()!.id = '2'; }).toThrow(TypeError);
    });
  });

  it('once() does not make the next listener miss the event, and a throwing listener is caught', () => {
    const events = new TenantEventEmitter();
    const next = vi.fn();
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    events.once('tenant.deleted', () => { throw new Error('boom'); });
    events.on('tenant.deleted', next);
    expect(() => events.emit('tenant.deleted', { tenantId: '1' })).not.toThrow();
    expect(next).toHaveBeenCalledTimes(1);
    log.mockRestore();
  });

  it('a failing plugin hook does not report a saved change as failed', async () => {
    const tenant = kit();
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const fail = async () => { throw new Error('hook'); };
    tenant.manager.use({ name: 'bad', onTenantCreate: fail, onTenantUpdate: fail, onTenantDelete: fail });
    const t = await tenant.addTenant({ name: 'A', slug: 'acme' });
    await tenant.manager.updateTenant(t.id, { name: 'B' });
    await tenant.deleteTenant(t.id);
    expect(await tenant.getTenant(t.id)).toBeNull();
    expect(log).toHaveBeenCalledTimes(3);
    log.mockRestore();
  });

  it('refuses an unknown status and another strategy', async () => {
    const tenant = kit();
    const t = await tenant.addTenant({ name: 'A', slug: 'acme' });
    await expect(tenant.manager.updateTenant(t.id, { status: 'banana' as never })).rejects.toThrow(/Unknown status/);
    await expect(tenant.manager.updateTenant(t.id, { strategy: 'schema' })).rejects.toThrow(/strategy/);
    await expect(tenant.manager.updateTenant(t.id, { strategy: 'tenantId', status: 'suspended' })).resolves.toBeTruthy();
  });

  it('deleteData stops the tenant and removes rows written while it ran', async () => {
    const adapter = createMemoryAdapter();
    const remove = adapter.deleteTenantData.bind(adapter);
    let passes = 0;
    let late: (() => Promise<unknown>) | undefined;
    adapter.deleteTenantData = async (t) => {
      const n = await remove(t);
      if (++passes === 1) await late!(); // a request that was already running writes after the first pass
      return n;
    };
    const tenant = createTenant({ adapter });
    const t = await tenant.addTenant({ name: 'A', slug: 'acme' });
    late = async () => {
      expect((await tenant.getTenant(t.id))?.status).toBe('inactive');
      await tenant.db('late').insert({ a: 1 });
    };
    await tenant.deleteTenant(t.id, { deleteData: true });
    expect(passes).toBe(2);
    await TenantContextManager.run({ ...context(), id: t.id }, async () => {
      expect(await tenant.db('late').count()).toBe(0);
    });
  });

  it('two attachTenant() calls at once: only one organization gets the tenant', async () => {
    const tenant = kit();
    const t = await tenant.addTenant({ name: 'A', slug: 'acme' });
    const [a, b] = await Promise.all(['one', 'two'].map((slug) => tenant.manager.createOrganization({ name: slug, slug })));
    const results = await Promise.allSettled([tenant.manager.attachTenant(t.id, a!.id), tenant.manager.attachTenant(t.id, b!.id)]);
    expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
  });

  it('sort takes 1 or -1 and limit a number from 0', async () => {
    const tenant = kit();
    const t = await tenant.addTenant({ name: 'A', slug: 'acme' });
    await tenant.runAsTenant(t.id, async () => {
      await expect(tenant.db('x').find({}, { sort: { a: 'desc' as never } })).rejects.toThrow(/1 or -1/);
      await expect(tenant.db('x').find({}, { limit: -1 })).rejects.toThrow(/from 0/);
    });
  });
});
