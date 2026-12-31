/** Needs TENANT_TEST_MONGO_URI. Tenants with their own database: deleting them, and names that are not theirs. */
import { describe, it, expect, afterAll } from 'vitest';
import { MongoClient } from 'mongodb';
import { createTenant } from '@node-tenant/tenant-core';
import { createMongoAdapter } from '../index.js';

const URI = process.env['TENANT_TEST_MONGO_URI'];

describe.skipIf(!URI)('MongoDB database tenants', () => {
  const run = `dbt${Date.now().toString(36)}_`;
  const url = new URL(URI ?? 'mongodb://127.0.0.1');
  url.pathname = `/${run}control`;
  const tenant = createTenant({ strategy: 'database', adapter: createMongoAdapter({ connection: url.toString(), dbPrefix: run }) });
  const names = async () => {
    const c = await MongoClient.connect(URI!);
    const r = (await c.db().admin().listDatabases()).databases.map((d) => d.name).filter((n) => n.startsWith(run));
    return { c, r };
  };
  afterAll(async () => {
    const { c, r } = await names();
    for (const n of r) await c.db(n).dropDatabase();
    await c.close();
    await tenant.close();
  });

  it('requests that are still running do not bring a deleted database back', async () => {
    for (let round = 0; round < 5; round++) {
      await tenant.addTenant({ name: 'S', slug: 'shop' });
      const timer = setInterval(() => {
        void tenant.runAsTenant('shop', () => tenant.db('notes').insert({ round })).catch(() => undefined);
      }, 3);
      await new Promise((r) => setTimeout(r, 40));
      await tenant.deleteTenant('shop', { deleteData: true });
      await new Promise((r) => setTimeout(r, 40));
      clearInterval(timer);
      const { c, r } = await names();
      await c.close();
      expect(r).not.toContain(`${run}shop`);
    }
  }, 30_000);

  it('a tenant cannot use (or drop) the main database', async () => {
    await tenant.addTenant({ name: 'S', slug: 'keep' });
    await expect(tenant.addTenant({ name: 'C', slug: 'control' })).rejects.toThrow(/not a tenant's/);
    await expect(tenant.ensureTenant({ name: 'C', slug: 'control' })).rejects.toThrow(/not a tenant's/);
    expect((await tenant.listTenants()).map((t) => t.slug)).toEqual(['keep']);
  });

  it('an index with another name does not stop tenant.db()', async () => {
    const t = (await tenant.getTenant('keep'))!;
    const db = (await tenant.adapter!.switchTo(t)) as import('mongodb').Db;
    await db.collection('orders').createIndex({ tenantId: 1 }, { name: 'by_tenant' });
    await tenant.runAsTenant('keep', () => tenant.db('orders').insert({ n: 1 }));
    expect(await tenant.runAsTenant('keep', () => tenant.db('orders').count())).toBe(1);
  });
});
