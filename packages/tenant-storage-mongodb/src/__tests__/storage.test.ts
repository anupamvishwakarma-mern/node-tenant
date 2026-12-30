import { describe, it, expect, beforeEach } from 'vitest';
import { createTenant, type StorageAdapter } from '@node-tenant/tenant-core';
import { createMongoStorage, mongooseStorage } from '../index.js';
import { createFakeDb } from './fake-db.js';

const base = { strategy: 'tenantId' as const, status: 'active' as const, config: {} };

describe('createMongoStorage', () => {
  let storage: StorageAdapter;
  let collections: Map<string, Record<string, unknown>[]>;

  beforeEach(() => {
    const fake = createFakeDb();
    storage = createMongoStorage(fake.db);
    collections = fake.collections;
  });

  it('creates and reads tenants by id and slug (no _id leaks out)', async () => {
    const t = await storage.createTenant({ ...base, name: 'Acme', slug: 'acme' });
    expect(t.id).toBeTruthy();
    expect(t).not.toHaveProperty('_id');
    expect(collections.get('tenants')![0]!['_id']).toBe(t.id);
    expect(await storage.getTenant(t.id)).toMatchObject({ slug: 'acme' });
    expect(await storage.getTenantBySlug('acme')).toMatchObject({ id: t.id });
    expect(await storage.getTenantBySlug('nope')).toBeNull();
  });

  it('updates, lists with filter and deletes tenants', async () => {
    const a = await storage.createTenant({ ...base, name: 'A', slug: 'a' });
    await storage.createTenant({ ...base, name: 'B', slug: 'b' });
    const updated = await storage.updateTenant(a.id, { status: 'suspended' });
    expect(updated.status).toBe('suspended');
    expect(await storage.listTenants({ status: 'active' })).toHaveLength(1);
    expect(await storage.listTenants()).toHaveLength(2);
    await storage.deleteTenant(a.id);
    expect(await storage.getTenant(a.id)).toBeNull();
  });

  it('stores organizations, domains, relationships and shares', async () => {
    const org = await storage.createOrganization({ name: 'Org', slug: 'org' });
    expect(await storage.getOrganization(org.id)).toMatchObject({ name: 'Org' });
    expect((await storage.updateOrganization(org.id, { name: 'Org 2' })).name).toBe('Org 2');
    expect(await storage.listOrganizations()).toHaveLength(1);

    const t = await storage.createTenant({ ...base, name: 'A', slug: 'a', organizationId: org.id });
    const u = await storage.createTenant({ ...base, name: 'B', slug: 'b' });
    await storage.createDomain({ tenantId: t.id, domain: 'a.com', isPrimary: true });
    expect(await storage.getDomainByHost('a.com')).toMatchObject({ tenantId: t.id });

    await storage.createRelationship({ sourceTenantId: t.id, targetTenantId: u.id, type: 'partner' });
    expect(await storage.getRelationships(u.id)).toHaveLength(1);

    await storage.createResourceShare({
      resourceType: 'doc', resourceId: 'd1', ownerTenantId: t.id, targetTenantId: u.id, permission: 'read',
    });
    expect(await storage.getResourceShares({ targetTenantId: u.id })).toHaveLength(1);
    expect(await storage.getResourceShares({ targetTenantId: t.id })).toHaveLength(0);
  });

  it('lists audit logs newest first with a limit', async () => {
    for (let i = 0; i < 3; i++) {
      await storage.createAuditLog({ tenantId: 't', action: `a${i}` });
      await new Promise((r) => setTimeout(r, 2));
    }
    const logs = await storage.listAuditLogs('t', 2);
    expect(logs.map((l) => l.action)).toEqual(['a2', 'a1']);
  });

  it('works with createTenant() from tenant-core (slug validation + duplicates)', async () => {
    const tenancy = createTenant({ storage });
    await tenancy.addTenant({ name: 'Acme', slug: 'acme' });
    await expect(tenancy.addTenant({ name: 'Acme', slug: 'acme' })).rejects.toThrow(/already exists/);
    await expect(tenancy.addTenant({ name: 'Bad', slug: "x'; drop" })).rejects.toThrow(/Invalid tenant slug/);
    expect(await storage.listTenants()).toHaveLength(1);
  });
});

describe('mongooseStorage', () => {
  const fakeConnection = (state: number) => {
    const { db } = createFakeDb();
    const conn = {
      readyState: state,
      db: state === 1 ? db : undefined,
      asPromiseCalls: 0,
      async asPromise() {
        conn.asPromiseCalls++;
        conn.readyState = 1;
        conn.db = db;
        return conn;
      },
    };
    return conn;
  };

  it('works with an already-open connection', async () => {
    const conn = fakeConnection(1);
    const storage = mongooseStorage(conn);
    const t = await storage.createTenant({ ...base, name: 'Acme', slug: 'acme' });
    expect(await storage.getTenantBySlug('acme')).toMatchObject({ id: t.id });
    expect(conn.asPromiseCalls).toBe(0);
  });

  it('waits for a connection that is still connecting', async () => {
    const conn = fakeConnection(2);
    const storage = mongooseStorage(conn); // created BEFORE the connection is open
    await storage.createTenant({ ...base, name: 'Acme', slug: 'acme' });
    expect(conn.asPromiseCalls).toBe(1);
    expect(await storage.listTenants()).toHaveLength(1);
  });

  it('gives a clear error when mongoose.connect() was never called', async () => {
    const storage = mongooseStorage({ readyState: 0, db: undefined, asPromise: async () => undefined });
    await expect(storage.listTenants()).rejects.toThrow(/mongoose.connect/);
  });

  it('with no argument uses the default mongoose connection (via the real package)', async () => {
    const storage = mongooseStorage();
    // mongoose is not connected in unit tests → clear error, proving the default connection was used
    await expect(storage.listTenants()).rejects.toThrow(/Mongoose is not connected/);
  });

  it('plugs into createTenant()', async () => {
    const tenant = createTenant({ strategy: 'tenantId', resolver: 'subdomain', storage: mongooseStorage(fakeConnection(1)) });
    await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' });
    expect((await tenant.listTenants()).map((t) => t.slug)).toEqual(['acme']);
  });
});

describe('indexes (duplicate slug / domain protection)', () => {
  it('creates the indexes once, before the first operation', async () => {
    const fake = createFakeDb();
    const storage = createMongoStorage(fake.db);
    await storage.listTenants();
    await storage.listTenants();
    expect(fake.indexes).toEqual([
      { collection: 'tenants', keys: { slug: 1 }, unique: true },
      { collection: 'tenant_organizations', keys: { slug: 1 }, unique: true },
      { collection: 'tenant_domains', keys: { domain: 1 }, unique: true },
      { collection: 'resource_shares', keys: { resourceType: 1, resourceId: 1, targetTenantId: 1 }, unique: false },
      { collection: 'audit_logs', keys: { tenantId: 1, createdAt: -1 }, unique: false },
      { collection: 'tenants', keys: { id: 1 }, unique: true },
    ]);
  });

  it('autoIndex: false creates no indexes; ensureIndexes() creates them on demand', async () => {
    const fake = createFakeDb();
    const storage = createMongoStorage(fake.db, { autoIndex: false });
    await storage.listTenants();
    expect(fake.indexes).toEqual([]);
    await storage.ensureIndexes();
    expect(fake.indexes).toHaveLength(6);
  });

  it('a duplicate slug that slips past the core check becomes a clear error', async () => {
    const storage = createMongoStorage(createFakeDb().db);
    await storage.createTenant({ ...base, name: 'A', slug: 'acme' });
    // storage.createTenant directly = no core pre-check, so only the unique index protects us
    await expect(storage.createTenant({ ...base, name: 'B', slug: 'acme' })).rejects.toThrow(
      '[tenant-storage-mongodb] Tenant slug "acme" already exists',
    );
    expect(await storage.listTenants()).toHaveLength(1);
  });

  it('a duplicate domain becomes a clear error', async () => {
    const storage = createMongoStorage(createFakeDb().db);
    await storage.createDomain({ tenantId: 'a', domain: 'shop.example.com', isPrimary: true });
    await expect(
      storage.createDomain({ tenantId: 'b', domain: 'shop.example.com', isPrimary: true }),
    ).rejects.toThrow('[tenant-storage-mongodb] Domain "shop.example.com" already exists');
  });

  it('if indexes cannot be built, reads work, new tenants are refused and Node warns once', async () => {
    const warnings: Error[] = [];
    const onWarning = (w: Error) => warnings.push(w);
    process.on('warning', onWarning);
    try {
      const storage = createMongoStorage(createFakeDb({ failCreateIndex: true }).db);
      await expect(storage.createTenant({ ...base, name: 'A', slug: 'acme' })).rejects.toThrow(/E11000/);
      expect(await storage.listTenants()).toHaveLength(0);
      await new Promise((r) => setTimeout(r, 0)); // warnings are emitted on next tick
      expect(warnings).toHaveLength(1);
      expect(warnings[0]!.message).toMatch(/refused until they exist/);
      await expect(storage.ensureIndexes()).rejects.toThrow(/E11000/);
    } finally {
      process.off('warning', onWarning);
    }
  });

  it('mongooseStorage passes options through', async () => {
    const fake = createFakeDb();
    const storage = mongooseStorage({ readyState: 1, db: fake.db, asPromise: async () => undefined }, { autoIndex: false });
    await storage.listTenants();
    expect(fake.indexes).toEqual([]);
  });
});
