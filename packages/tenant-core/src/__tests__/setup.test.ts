import { describe, it, expect } from 'vitest';
import { createTenant } from '../setup.js';
import { TenantManager } from '../manager.js';
import { InvalidTenantSlugError } from '../slug.js';
import { createInMemoryStorage } from './in-memory-storage.js';

describe('createTenant() convenience wrapper', () => {
  it('without adapter or storage: a helpful error listing every database package', () => {
    let message = '';
    try {
      createTenant({});
    } catch (err) {
      message = (err as Error).message;
    }
    expect(message).toMatch(/needs an `adapter` \(recommended\) or a `storage`/);
    for (const pkg of ['tenant-mongodb mongodb', 'tenant-postgres pg', 'tenant-mysql mysql2', 'tenant-sqlserver mssql']) {
      expect(message).toContain(`npm install @node-tenant/${pkg}`);
    }
    for (const f of ['createMongoAdapter', 'createPostgresAdapter', 'createMysqlAdapter', 'createSqlServerAdapter']) {
      expect(message).toContain(f);
    }
  });

  it('wires a TenantManager with sensible defaults', () => {
    const storage = createInMemoryStorage();
    const tenancy = createTenant({ storage });
    expect(tenancy.manager).toBeInstanceOf(TenantManager);
    expect(tenancy.manager.storage).toBe(storage);
    expect(tenancy.storage).toBe(storage);
    expect(tenancy.strategy).toBe('tenantId');
    expect(typeof tenancy.resolver).toBe('function');
  });

  it('addTenant() fills strategy, status and config', async () => {
    const tenancy = createTenant({ storage: createInMemoryStorage(), strategy: 'database' });
    const t = await tenancy.addTenant({ name: 'Acme', slug: 'acme' });
    expect(t).toMatchObject({ slug: 'acme', strategy: 'database', status: 'active', config: {} });
  });

  it('addTenant() validates the slug', async () => {
    const tenancy = createTenant({ storage: createInMemoryStorage() });
    await expect(tenancy.addTenant({ name: 'Bad', slug: 'bad-slug' })).rejects.toThrow(
      InvalidTenantSlugError,
    );
  });

  it('ensureTenant() is idempotent', async () => {
    const tenancy = createTenant({ storage: createInMemoryStorage() });
    const a = await tenancy.ensureTenant({ name: 'Acme', slug: 'acme' });
    const b = await tenancy.ensureTenant({ name: 'Acme', slug: 'acme' });
    expect(b.id).toBe(a.id);
    expect(await tenancy.manager.listTenants()).toHaveLength(1);
  });

  it("'header' resolver (default) reads x-tenant-id by slug or id", async () => {
    const tenancy = createTenant({ storage: createInMemoryStorage() });
    const t = await tenancy.addTenant({ name: 'Acme', slug: 'acme' });
    expect(await tenancy.resolver({ headers: { 'x-tenant-id': 'acme' } })).toMatchObject({ tenantId: t.id });
    expect(await tenancy.resolver({ headers: { 'x-tenant-id': t.id } })).toMatchObject({ tenantId: t.id });
    expect(await tenancy.resolver({ headers: {} })).toBeNull();
  });

  it('custom header name', async () => {
    const tenancy = createTenant({ storage: createInMemoryStorage(), headerName: 'X-Org' });
    const t = await tenancy.addTenant({ name: 'Acme', slug: 'acme' });
    expect(await tenancy.resolver({ headers: { 'x-org': 'acme' } })).toMatchObject({ tenantId: t.id });
  });

  it("'subdomain' and 'path' shortcuts", async () => {
    const storage = createInMemoryStorage();
    const sub = createTenant({ storage, resolver: 'subdomain' });
    const t = await sub.addTenant({ name: 'Acme', slug: 'acme' });
    expect(await sub.resolver({ hostname: 'acme.myapp.com' })).toMatchObject({ tenantId: t.id });

    const path = createTenant({ storage, resolver: 'path' });
    expect(await path.resolver({ url: '/acme/users' })).toMatchObject({ tenantId: t.id });
  });

  it("'domain' shortcut", async () => {
    const storage = createInMemoryStorage();
    const tenancy = createTenant({ storage, resolver: 'domain' });
    const t = await tenancy.addTenant({ name: 'Acme', slug: 'acme' });
    await storage.createDomain({ tenantId: t.id, domain: 'acme.com', isPrimary: true });
    expect(await tenancy.resolver({ hostname: 'acme.com' })).toMatchObject({ tenantId: t.id });
  });

  it('accepts a custom resolver function', async () => {
    const tenancy = createTenant<{ tenant: string }>({
      storage: createInMemoryStorage(),
      resolver: (req) => ({ tenantId: req.tenant }),
    });
    expect(await tenancy.resolver({ tenant: 'abc' })).toEqual({ tenantId: 'abc' });
  });

  it('rejects an unknown resolver name', () => {
    expect(() =>
      // @ts-expect-error testing runtime guard
      createTenant({ storage: createInMemoryStorage(), resolver: 'cookie' }),
    ).toThrow(/Unknown resolver/);
  });

  it('current()/runAsTenant() expose the tenant context', async () => {
    const tenancy = createTenant({ storage: createInMemoryStorage() });
    await tenancy.addTenant({ name: 'Acme', slug: 'acme' });
    expect(tenancy.current()).toBeUndefined();
    const slug = await tenancy.runAsTenant('acme', async () => tenancy.currentOrThrow().slug);
    expect(slug).toBe('acme');
  });
});
