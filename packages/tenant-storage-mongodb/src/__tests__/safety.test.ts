import { describe, it, expect, afterAll, beforeAll, vi } from 'vitest';
import { MongoClient, type Db } from 'mongodb';
import { createTenant } from '@node-tenant/tenant-core';
import { createMongoStorage } from '../index.js';

const URI = process.env['TENANT_TEST_MONGO_URI'];

describe.skipIf(!URI)('createMongoStorage safety', () => {
  let client: MongoClient;
  const names: string[] = [];
  const fresh = (name: string): Db => {
    names.push(`safety_${process.pid}_${name}`);
    return client.db(names[names.length - 1]);
  };
  beforeAll(async () => {
    client = await new MongoClient(URI!).connect();
  });
  afterAll(async () => {
    for (const n of names) await client.db(n).dropDatabase();
    await client.close();
  });

  it('operator objects never select or delete a tenant', async () => {
    const tenant = createTenant({ strategy: 'tenantId', resolver: 'header', storage: createMongoStorage(fresh('ids')) });
    const a = await tenant.addTenant({ name: 'Glob', slug: 'globex' });
    for (const bad of [{ $ne: null }, { $regex: '^glob' }] as never[]) {
      expect(await tenant.storage.getTenant(bad)).toBeNull();
      await expect(tenant.manager.runAsTenant(bad, async () => 1)).rejects.toThrow(/needs a tenant/);
      await expect(tenant.manager.deleteTenant(bad)).rejects.toThrow(/non-empty/);
      await expect(tenant.storage.deleteTenant(bad)).rejects.toThrow(/non-empty/);
      expect(await tenant.storage.listAuditLogs(bad)).toEqual([]);
    }
    await expect(tenant.storage.listTenants({ $where: 'true' } as never)).rejects.toThrow(/plain/);
    expect((await tenant.storage.getTenant(a.id))?.slug).toBe('globex');
  });

  it('refuses new tenants until the unique slug index exists, then recovers', async () => {
    vi.spyOn(process, 'emitWarning').mockImplementation(() => {});
    const db = fresh('index');
    await db.collection('tenants').insertMany([{ id: '1', slug: 'dup' }, { id: '2', slug: 'dup' }]);
    const storage = createMongoStorage(db);
    const data = { name: 'N', slug: 'new', strategy: 'tenantId', status: 'active', config: {} } as const;
    await expect(storage.createTenant({ ...data })).rejects.toThrow(/duplicate key/i);
    expect((await storage.getTenant('1'))?.slug).toBe('dup');
    await db.collection('tenants').deleteOne({ id: '2' });
    const made = await storage.createTenant({ ...data, id: '1', _id: 'x' } as never);
    expect(made.id).not.toBe('1');
    vi.restoreAllMocks();
  });

  it('keeps one share, and updates only known fields', async () => {
    const storage = createMongoStorage(fresh('share'));
    const share = { resourceType: 'doc', resourceId: 'd', ownerTenantId: 'a', targetTenantId: 'b', permission: 'read' } as const;
    const one = await storage.createResourceShare(share);
    const two = await storage.createResourceShare({ ...share, permission: 'write' });
    expect(two.id).toBe(one.id);
    await storage.deleteResourceShare(one.id);
    expect(await storage.getResourceShares({ targetTenantId: 'b' })).toEqual([]);

    const t = await storage.createTenant({ name: 'N', slug: 's', strategy: 'tenantId', status: 'active', config: {} });
    const u = await storage.updateTenant(t.id, { name: undefined, status: null, createdAt: new Date(0) } as never);
    expect([u.name, u.status, u.createdAt]).toEqual(['N', 'active', t.createdAt]);
    await expect(storage.updateTenant('missing', { name: 'x' })).rejects.toThrow(/not found/);
    expect(await storage.listAuditLogs(t.id, 0)).toEqual([]);
  });
});
