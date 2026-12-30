import { describe, it, expect, vi, expectTypeOf } from 'vitest';
import type { Db } from 'mongodb';
import type { MongoClient } from 'mongodb';
import { InvalidTenantSlugError, TenantManager, type Tenant } from '@node-tenant/tenant-core';
import { createMongoDBDatabaseAdapter } from '../index.js';

function fakeClient() {
  const calls: string[] = [];
  const dbs = new Map<string, { name: string; command: any; dropDatabase: any }>();
  const client = {
    db: vi.fn((name: string) => {
      calls.push(name);
      if (!dbs.has(name)) {
        const collection = () => ({ countDocuments: async () => 0 });
        dbs.set(name, { name, command: vi.fn(async () => ({ ok: 1 })), dropDatabase: vi.fn(async () => true), collection } as never);
      }
      return dbs.get(name)!;
    }),
  };
  return { client: client as unknown as MongoClient, calls, dbs };
}

const tenant = (slug: string): Tenant => ({
  id: `id-${slug}`, name: slug, slug, strategy: 'database', status: 'active', config: {},
});

describe('createMongoDBDatabaseAdapter (database-per-tenant)', () => {
  vi.spyOn(console, 'log').mockImplementation(() => {});

  it('uses tenant_<slug> by default', async () => {
    const { client, calls } = fakeClient();
    const adapter = createMongoDBDatabaseAdapter({ client });
    const db = (await adapter.switchTenant(tenant('acme'))) as unknown as { name: string };
    expect(db.name).toBe('tenant_acme');
    expect(calls).toEqual(['tenant_acme']);
  });

  it('switchTenant is typed to return a Db', () => {
    const { client } = fakeClient();
    const adapter = createMongoDBDatabaseAdapter({ client });
    expectTypeOf(adapter.switchTenant).returns.toEqualTypeOf<Promise<Db>>();
  });

  it('honours a custom prefix', async () => {
    const { client } = fakeClient();
    const adapter = createMongoDBDatabaseAdapter({ client, dbPrefix: 'app_' });
    expect(((await adapter.switchTenant(tenant('acme'))) as unknown as { name: string }).name).toBe('app_acme');
  });

  it('createTenantDatabase does not write to the console', async () => {
    const { client } = fakeClient();
    const log = vi.spyOn(console, 'log');
    log.mockClear();
    await createMongoDBDatabaseAdapter({ client }).createTenantDatabase(tenant('acme'));
    expect(log).not.toHaveBeenCalled();
  });

  it('createTenantDatabase pings and deleteTenantDatabase drops', async () => {
    const { client, dbs } = fakeClient();
    const adapter = createMongoDBDatabaseAdapter({ client });
    await adapter.createTenantDatabase(tenant('acme'));
    expect(dbs.get('tenant_acme')!.command).toHaveBeenCalledWith({ ping: 1 });
    await adapter.deleteTenantDatabase(tenant('acme'));
    expect(dbs.get('tenant_acme')!.dropDatabase).toHaveBeenCalled();
  });

  it('seedTenant passes the tenant Db to seedFn', async () => {
    const { client } = fakeClient();
    const adapter = createMongoDBDatabaseAdapter({ client });
    const seen: string[] = [];
    await adapter.seedTenant(tenant('acme'), async (db) => { seen.push((db as { name: string }).name); });
    expect(seen).toEqual(['tenant_acme']);
    await expect(adapter.seedTenant(tenant('acme'))).rejects.toThrow(/seedFn is required/);
  });

  it.each(['bad slug', 'a-b', 'admin;drop', '../x', '$cmd'])(
    'refuses unsafe slug %j without touching MongoDB',
    async (slug) => {
      const { client, calls } = fakeClient();
      const adapter = createMongoDBDatabaseAdapter({ client });
      await expect(adapter.switchTenant(tenant(slug))).rejects.toThrow(InvalidTenantSlugError);
      await expect(adapter.deleteTenantDatabase(tenant(slug))).rejects.toThrow(InvalidTenantSlugError);
      expect(calls).toEqual([]);
    },
  );

  it.each(['control', 'Control'.toLowerCase()])('refuses the documented control database (slug %s)', async (slug) => {
    const { client, calls } = fakeClient();
    const adapter = createMongoDBDatabaseAdapter({ client });
    await expect(adapter.switchTenant(tenant(slug))).rejects.toThrow(/reserved/);
    await expect(adapter.deleteTenantDatabase(tenant(slug))).rejects.toThrow(/reserved/);
    expect(calls).toEqual([]);
  });

  it('refuses controlDatabase and names over 63 characters', async () => {
    const { client, calls } = fakeClient();
    await expect(createMongoDBDatabaseAdapter({ client, controlDatabase: 'tenant_registry' }).switchTenant(tenant('registry'))).rejects.toThrow(/reserved/);
    await expect(createMongoDBDatabaseAdapter({ client, dbPrefix: 'p'.repeat(27) }).switchTenant(tenant('s'.repeat(50)))).rejects.toThrow(/63/);
    expect(calls).toEqual([]);
  });

  it('TenantManager creates the tenant database for strategy "database"', async () => {
    const { client, calls } = fakeClient();
    const { createInMemoryStorageForTests } = await import('./memory-storage.js');
    const manager = new TenantManager({
      storage: createInMemoryStorageForTests(),
      database: createMongoDBDatabaseAdapter({ client }),
    });
    await manager.createTenant({ name: 'Acme', slug: 'acme', strategy: 'database', status: 'active', config: {} });
    expect(calls).toContain('tenant_acme');
  });
});
