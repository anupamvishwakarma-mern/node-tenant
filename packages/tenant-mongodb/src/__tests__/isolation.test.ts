/** Needs TENANT_TEST_MONGO_URI. The tenant list, slugs, filter values and ids on a real MongoDB. */
import { describe, it, expect, afterAll } from 'vitest';
import { MongoClient, ObjectId } from 'mongodb';
import { createTenant } from '@node-tenant/tenant-core';
import { createMongoStorage } from '@node-tenant/tenant-storage-mongodb';
import { createMongoAdapter, createMongoDBDatabaseAdapter } from '../index.js';

const URI = process.env['TENANT_TEST_MONGO_URI'];

describe.skipIf(!URI)('isolation on a real MongoDB', () => {
  const run = `iso${Date.now().toString(36)}_`;
  const url = new URL(URI ?? 'mongodb://127.0.0.1');
  url.pathname = `/${run}main`;
  const tenant = createTenant({ strategy: 'tenantId', adapter: createMongoAdapter({ connection: url.toString(), dbPrefix: run }) });

  afterAll(async () => {
    const c = await MongoClient.connect(URI!);
    for (const { name } of (await c.db().admin().listDatabases()).databases) if (name.startsWith(run)) await c.db(name).dropDatabase();
    await c.close();
    await tenant.close();
  });

  it('manual setup: no tenant can use the database that holds the tenant list, whatever its name', async () => {
    const client = await MongoClient.connect(URI!);
    const registry = client.db(`${run}registry`);
    const manual = createTenant({
      strategy: 'database',
      storage: createMongoStorage(registry),
      database: createMongoDBDatabaseAdapter({ client, dbPrefix: run }),
    });
    await manual.addTenant({ name: 'A', slug: 'acme' });
    await expect(manual.addTenant({ name: 'R', slug: 'registry' })).rejects.toThrow(/holds the tenant list/);
    expect((await manual.listTenants()).map((t) => t.slug)).toEqual(['acme']);
    await client.close();
  });

  it('a database tenant keeps its slug; a shared-database tenant can change it', async () => {
    const own = await tenant.addTenant({ name: 'O', slug: 'own', strategy: 'database' });
    await expect(tenant.manager.updateTenant(own.id, { slug: 'own2' })).rejects.toThrow(/named after it/);
    await expect(tenant.manager.updateTenant(own.id, { slug: 'own', name: 'Renamed' })).resolves.toMatchObject({ name: 'Renamed' });
    const shared = await tenant.addTenant({ name: 'S', slug: 'shared' });
    await expect(tenant.manager.updateTenant(shared.id, { slug: 'shared2' })).resolves.toMatchObject({ slug: 'shared2' });
  });

  it('operator objects, _id, extra sort keys and skip are refused or removed; reads create nothing', async () => {
    await tenant.addTenant({ name: 'A', slug: 'acme' });
    await tenant.addTenant({ name: 'G', slug: 'globex' });
    const fixed = new ObjectId();
    await tenant.runAsTenant('globex', () => tenant.db('users').insert({ name: 'g', _id: fixed } as never));
    await tenant.runAsTenant('acme', async () => {
      const users = tenant.db('users');
      await users.insert({ name: 'a', password: 'x', _id: fixed } as never); // no duplicate error: _id is ignored
      for (const bad of [{ $ne: null }, { $regex: '.' }, /./, ['x']]) {
        await expect(users.findOne({ password: bad } as never)).rejects.toThrow(/plain value/);
        await expect(users.delete({ name: bad } as never)).rejects.toThrow(/plain value/);
      }
      await expect(users.find({}, { sort: { name: 1, password: 1 } })).rejects.toThrow(/one field/);
      await expect(users.find({}, { skip: 1 } as never)).rejects.toThrow(/no option "skip"/);
      expect(await users.update({ name: 'a' }, { _id: new ObjectId(), password: 'y' } as never)).toBe(1);
      expect(await users.count()).toBe(1);
      expect(await tenant.db('typo_name').find()).toEqual([]);
    });
    const c = await MongoClient.connect(URI!);
    const names = (await c.db(`${run}main`).listCollections().toArray()).map((x) => x.name);
    await c.close();
    expect(names).not.toContain('typo_name');
  });
});
