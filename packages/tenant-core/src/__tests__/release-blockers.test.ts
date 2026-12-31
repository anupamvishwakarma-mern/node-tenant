import { describe, expect, it } from 'vitest';
import { createTenant } from '../setup.js';
import { createInMemoryStorage } from './in-memory-storage.js';
import { pathResolver, subdomainResolver } from '../resolvers.js';

describe('a deleted database tenant keeps its slug when nothing dropped the database', () => {
  it('refuses the slug until releaseSlug()', async () => {
    const tenant = createTenant({ strategy: 'database', storage: createInMemoryStorage() });
    const old = await tenant.addTenant({ name: 'Old', slug: 'shop' });
    await tenant.deleteTenant(old.id);

    expect(await tenant.getTenant('shop')).toBeNull();
    expect(await tenant.getTenant(old.id)).toBeNull();
    expect(await tenant.listTenants()).toEqual([]);
    await expect(tenant.addTenant({ name: 'New', slug: 'shop' })).rejects.toThrow(/deleted tenant/);
    await expect(tenant.ensureTenant({ name: 'New', slug: 'shop' })).rejects.toThrow(/deleted tenant/);
    await expect(tenant.deleteTenant(old.id)).rejects.toThrow(/not found/);

    await tenant.manager.releaseSlug('shop');
    await expect(tenant.addTenant({ name: 'New', slug: 'shop' })).resolves.toMatchObject({ slug: 'shop' });
  });

  it('releaseSlug: true frees it at once; tenantId tenants are not affected', async () => {
    const tenant = createTenant({ strategy: 'database', storage: createInMemoryStorage() });
    const a = await tenant.addTenant({ name: 'A', slug: 'a' });
    await tenant.deleteTenant(a.id, { releaseSlug: true });
    await tenant.addTenant({ name: 'A', slug: 'a' });

    const shared = createTenant({ strategy: 'tenantId', storage: createInMemoryStorage() });
    const b = await shared.addTenant({ name: 'B', slug: 'b' });
    await shared.deleteTenant(b.id);
    await shared.addTenant({ name: 'B', slug: 'b' });
  });
});

describe('resolvers', () => {
  const storage = createInMemoryStorage();

  it('pathResolver reads the URL before a mounted router removed its first part', async () => {
    await storage.createTenant({ name: 'Acme', slug: 'acme', strategy: 'tenantId', status: 'active', config: {} });
    await storage.createTenant({ name: 'Globex', slug: 'globex', strategy: 'tenantId', status: 'active', config: {} });
    const found = await pathResolver(storage)({ url: '/globex', originalUrl: '/acme/globex' });
    expect(found?.tenantId).toBe((await storage.getTenantBySlug('acme'))!.id);
  });

  it('baseDomain refuses another domain', async () => {
    const resolve = subdomainResolver(storage, { baseDomain: 'myapp.com' });
    expect(await resolve({ headers: { host: 'acme.attacker.net' } })).toBeNull();
    expect(await resolve({ headers: { host: 'acme.myapp.com' } })).not.toBeNull();
  });
});
