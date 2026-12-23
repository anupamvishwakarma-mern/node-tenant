/**
 * Integration tests against a REAL MongoDB.
 * Skipped unless TENANT_TEST_MONGO_URI is set, e.g.
 *   TENANT_TEST_MONGO_URI=mongodb://127.0.0.1:27017 pnpm --filter @node-tenant/tenant-storage-mongodb test
 * Each test uses a throwaway database that is dropped afterwards.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { MongoClient } from 'mongodb';
import { createTenant } from '@node-tenant/tenant-core';
import { createMongoStorage } from '../index.js';

const URI = process.env['TENANT_TEST_MONGO_URI'];
const PREFIX = `nt_storage_it_${process.pid}`;

describe.skipIf(!URI)('createMongoStorage — real MongoDB', () => {
  let client: MongoClient;
  const used: string[] = [];
  const freshDb = (name: string) => {
    const dbName = `${PREFIX}_${name}`;
    used.push(dbName);
    return client.db(dbName);
  };

  beforeAll(async () => {
    client = await new MongoClient(URI!).connect();
  });

  afterAll(async () => {
    for (const name of used) await client.db(name).dropDatabase();
    await client.close();
  });

  it('two concurrent creates with the same slug: exactly one wins', async () => {
    const tenant = createTenant({ storage: createMongoStorage(freshDb('race')) });
    const results = await Promise.allSettled(
      Array.from({ length: 5 }, (_, i) => tenant.addTenant({ name: `Wayne ${i}`, slug: 'wayne' })),
    );
    const ok = results.filter((r) => r.status === 'fulfilled');
    const failed = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
    expect(ok).toHaveLength(1);
    expect(failed).toHaveLength(4);
    for (const f of failed) expect(String(f.reason)).toMatch(/Tenant slug "wayne" already exists/);
    expect(await tenant.listTenants()).toHaveLength(1);
  });

  it('two concurrent domain claims: exactly one wins', async () => {
    const storage = createMongoStorage(freshDb('domains'));
    const results = await Promise.allSettled([
      storage.createDomain({ tenantId: 'a', domain: 'shop.example.com', isPrimary: true }),
      storage.createDomain({ tenantId: 'b', domain: 'shop.example.com', isPrimary: true }),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(String((results.find((r) => r.status === 'rejected') as PromiseRejectedResult).reason)).toMatch(
      /Domain "shop.example.com" already exists/,
    );
  });

  it('existing duplicate slugs: warns, keeps working, ensureIndexes() reports the problem', async () => {
    const db = freshDb('dupes');
    await db.collection('tenants').insertMany([
      { _id: 'x1' as any, id: 'x1', slug: 'acme', name: 'A', strategy: 'tenantId', status: 'active', config: {} },
      { _id: 'x2' as any, id: 'x2', slug: 'acme', name: 'B', strategy: 'tenantId', status: 'active', config: {} },
    ]);
    const warnings: Error[] = [];
    const onWarning = (w: Error) => warnings.push(w);
    process.on('warning', onWarning);
    try {
      const storage = createMongoStorage(db);
      expect(await storage.listTenants()).toHaveLength(2);
      await new Promise((r) => setTimeout(r, 0));
      expect(warnings.map((w) => w.message).join()).toMatch(/Duplicate tenant and organization slugs are NOT prevented/);
      await expect(storage.ensureIndexes()).rejects.toThrow(/E11000|duplicate/i);
    } finally {
      process.off('warning', onWarning);
    }
  });

  it('ensureIndexes() is idempotent and creates the expected indexes', async () => {
    const db = freshDb('idx');
    const storage = createMongoStorage(db, { autoIndex: false });
    await storage.ensureIndexes();
    await storage.ensureIndexes();
    const tenantIdx = await db.collection('tenants').indexes();
    expect(tenantIdx.find((i) => i.name === 'slug_1')?.unique).toBe(true);
    const domainIdx = await db.collection('tenant_domains').indexes();
    expect(domainIdx.find((i) => i.name === 'domain_1')?.unique).toBe(true);
  });
});
