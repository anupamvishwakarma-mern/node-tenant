/** Creating, deleting and finding tenants when something goes wrong half-way. */
import { describe, it, expect } from 'vitest';
import { createTenant } from '@node-tenant/tenant-core';
import { createMemoryAdapter } from '../testing.js';

const failOnce = <T extends object>(target: T, key: keyof T, message: string) => {
  const real = target[key] as unknown as (...args: unknown[]) => unknown;
  let failed = false;
  (target as any)[key] = async (...args: unknown[]) => {
    if (!failed) {
      failed = true;
      throw new Error(message);
    }
    return real.apply(target, args);
  };
};

describe('a database that fails half-way', () => {
  it('provisioning fails → addTenant() leaves no tenant, and ensureTenant() works the next time', async () => {
    const adapter = createMemoryAdapter();
    failOnce(adapter, 'provision', 'database is busy');
    const tenant = createTenant({ adapter, strategy: 'database' });
    await expect(tenant.addTenant({ name: 'N', slug: 'newco' })).rejects.toThrow('database is busy');
    expect(await tenant.getTenant('newco')).toBeNull();
    await tenant.ensureTenant({ name: 'N', slug: 'newco' });
    await tenant.runAsTenant('newco', () => tenant.db('notes').insert({ a: 1 }));
  });

  it('ensureTenant() on two servers: when one fails, the tenant of the other one stays', async () => {
    const adapter = createMemoryAdapter();
    const slow = { ...adapter, provision: () => new Promise<void>((_, no) => setTimeout(() => no(new Error('connection lost')), 60)) };
    const a = createTenant({ adapter: slow, strategy: 'database' });
    const b = createTenant({ adapter, strategy: 'database' });
    const first = expect(a.ensureTenant({ name: 'N', slug: 'race' })).rejects.toThrow('connection lost');
    await new Promise((r) => setTimeout(r, 20));
    const used = await b.ensureTenant({ name: 'N', slug: 'race' });
    await b.runAsTenant('race', () => b.db('notes').insert({ a: 1 }));
    await first;
    expect((await b.ensureTenant({ name: 'N', slug: 'race' })).id).toBe(used.id);
    expect(await b.runAsTenant('race', () => b.db('notes').count())).toBe(1);
  });

  it('a tenant is stopped while it is deleted, and until a failed deletion is repeated', async () => {
    const adapter = createMemoryAdapter();
    const tenant = createTenant({ adapter, strategy: 'database' });
    const t = await tenant.addTenant({ name: 'N', slug: 'going' });
    const drop = adapter.deprovision.bind(adapter);
    let during = '';
    adapter.deprovision = async (x) => {
      during = await tenant.runAsTenant('going', async () => 'still works').catch((e: Error) => e.message);
      adapter.deprovision = drop;
      throw new Error('connection lost');
    };
    await expect(tenant.deleteTenant('going', { deleteData: true })).rejects.toThrow('connection lost');
    expect(during).toMatch(/is being deleted/);
    await expect(tenant.ensureTenant({ name: 'N', slug: 'going' })).rejects.toThrow(/is being deleted/);
    // the maintainer can also keep it
    await tenant.manager.updateTenant(t.id, { status: 'active' });
    expect(await tenant.runAsTenant('going', async () => 'works')).toBe('works');
    await tenant.deleteTenant('going', { deleteData: true });
    expect(await tenant.getTenant('going')).toBeNull();
  });

  it('a plugin may call ensureTenant() for the tenant that is being created', async () => {
    const tenant = createTenant({ adapter: createMemoryAdapter(), strategy: 'database' });
    tenant.manager.use({ name: 'seed', onTenantCreate: async (t) => { await tenant.ensureTenant({ name: t.name, slug: t.slug }); } });
    expect((await tenant.ensureTenant({ name: 'N', slug: 'plug' })).slug).toBe('plug');
  }, 3000);

  it('dropping fails → the tenant stays, so its slug cannot be given to a new customer', async () => {
    const adapter = createMemoryAdapter();
    const tenant = createTenant({ adapter, strategy: 'database' });
    await tenant.addTenant({ name: 'Old', slug: 'shop' });
    failOnce(adapter, 'deprovision', 'connection lost');
    await expect(tenant.deleteTenant('shop', { deleteData: true })).rejects.toThrow('connection lost');
    await expect(tenant.addTenant({ name: 'New', slug: 'shop' })).rejects.toThrow(/already exists/);
    await tenant.deleteTenant('shop', { deleteData: true }); // try again
    expect(await tenant.getTenant('shop')).toBeNull();
  });

  it('ensureTenant() repairs a tenant whose database was never created', async () => {
    const adapter = createMemoryAdapter();
    const tenant = createTenant({ adapter, strategy: 'database' });
    await adapter.storage.createTenant({ name: 'N', slug: 'half', strategy: 'database', status: 'active', config: {} });
    await tenant.ensureTenant({ name: 'N', slug: 'half' });
    await tenant.runAsTenant('half', () => tenant.db('notes').insert({ a: 1 }));
  });

  it('ensureTenant() still reports real errors', async () => {
    const tenant = createTenant({ adapter: createMemoryAdapter() });
    await expect(tenant.ensureTenant({ name: 'x', slug: 'Not Valid' })).rejects.toThrow(/Invalid tenant slug/);
  });
});

describe('built-in resolvers accept every normal form of an address', () => {
  const setup = async (resolver: 'path' | 'subdomain' | 'domain') => {
    const tenant = createTenant({ adapter: createMemoryAdapter(), resolver });
    const acme = await tenant.addTenant({ name: 'Acme', slug: 'acme' });
    await tenant.storage.createDomain({ tenantId: acme.id, domain: 'Shop.Acme.com', isPrimary: true });
    return async (req: object) => ((await tenant.resolver(req)) ? 'found' : 'not found');
  };
  it('path: with a query string', async () => {
    const find = await setup('path');
    for (const url of ['/acme', '/acme?page=2', '/acme/?page=2', '/acme/users?x=/globex']) expect([url, await find({ url })]).toEqual([url, 'found']);
    expect(await find({ url: '/?acme' })).toBe('not found');
  });
  it('subdomain: capital letters and a port', async () => {
    const find = await setup('subdomain');
    for (const host of ['acme.myapp.com', 'ACME.MyApp.com', 'acme.localhost:3000', 'acme:3000']) expect([host, await find({ headers: { host } })]).toEqual([host, 'found']);
  });
  it('domain: capital letters (saved or sent), a port and a final dot', async () => {
    const find = await setup('domain');
    for (const host of ['shop.acme.com', 'SHOP.acme.com', 'shop.acme.com:8080', 'shop.acme.com.', 'shop.acme.com:']) expect([host, await find({ headers: { host } })]).toEqual([host, 'found']);
    expect(await find({ headers: { host: 'evil.com' } })).toBe('not found');
  });
});
