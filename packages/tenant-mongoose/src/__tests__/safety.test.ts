import { describe, it, expect, vi, afterEach } from 'vitest';
import mongoose from 'mongoose';
import { TenantContextManager } from '@node-tenant/tenant-core';
import { createConnectionPool, tenantIdPlugin } from '../index.js';
import { assertMongooseVersion } from '../version.js';

const URI = process.env['TENANT_TEST_MONGO_URI'];
afterEach(() => {
  vi.restoreAllMocks();
});

describe('startup checks', () => {
  it.each(['7.0.0', '7.8.7', '8.0.0', '8.1.3'])('refuses Mongoose %s', (v) => expect(() => assertMongooseVersion(v)).toThrow(/8\.2\.0/));
  it.each(['8.2.0', '8.24.1', '9.0.0'])('accepts Mongoose %s', (v) => expect(() => assertMongooseVersion(v)).not.toThrow());

  it('refuses a dotted or aliased tenant field', () => {
    expect(() => new mongoose.Schema({ a: String }).plugin(tenantIdPlugin, { field: 'owner.tenant' })).toThrow(/without a dot/);
    expect(() => new mongoose.Schema({ tenantId: { type: String, alias: 'org' } }).plugin(tenantIdPlugin)).toThrow(/alias/);
  });

  it('the pool never hands out the main database', () => {
    expect(() => createConnectionPool('mongodb://127.0.0.1:1/tenant_app')('app')).toThrow(/not a tenant's/);
  });
});

describe('connection pool failures', () => {
  it('an unreachable server rejects the query and does not leave a dead connection cached', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const pool = createConnectionPool('mongodb://127.0.0.1:1', 'tenant_', { serverSelectionTimeoutMS: 200 });
    const first = pool('acme');
    const User = first.model('User', new mongoose.Schema({ name: String }));
    await expect(User.find().maxTimeMS(100).exec()).rejects.toThrow();
    await new Promise((r) => setTimeout(r, 500)); // an unhandled rejection here would fail the run
    const second = pool('acme');
    expect(second).not.toBe(first);
  }, 30_000);
});

describe.skipIf(!URI)('real MongoDB', () => {
  it('$text stays first in an aggregation, and deleteData fails on a closed connection', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const dbName = `safety_${Date.now().toString(36)}`;
    const conn = await mongoose.createConnection(URI!, { dbName }).asPromise();
    const closed = await mongoose.createConnection(URI!, { dbName }).asPromise();
    const schema = new mongoose.Schema({ text: String });
    schema.index({ text: 'text' });
    schema.plugin(tenantIdPlugin);
    const Note = conn.model('TextNote', schema);
    closed.model('TextNote', schema);
    await Note.init();
    await closed.close();
    const asTenant = <T>(id: string, fn: () => PromiseLike<T>) =>
      TenantContextManager.run({ id, slug: id, strategy: 'tenantId', config: {} }, async () => await fn());
    await asTenant('a', () => Note.create({ text: 'blue pen' }));
    await asTenant('b', () => Note.create({ text: 'blue ink' }));
    const found = await asTenant('a', () => Note.aggregate([{ $match: { $text: { $search: 'blue' } } }]));
    expect(found).toHaveLength(1);
    const { getTenantDataCleaners } = await import('@node-tenant/tenant-core');
    const cleanA = async () => {
      for (const clean of getTenantDataCleaners()) await asTenant('a', async () => clean({ id: 'a', slug: 'a', strategy: 'tenantId' } as never));
    };
    await expect(cleanA()).rejects.toThrow('is closed');
    expect(await asTenant('a', () => Note.countDocuments())).toBe(1); // nothing deleted yet, so it can be retried
    closed.deleteModel('TextNote');
    await cleanA();
    expect(await asTenant('a', () => Note.countDocuments())).toBe(0);
    expect(await asTenant('b', () => Note.countDocuments())).toBe(1);
    await conn.dropDatabase();
    await conn.close();
  }, 30_000);
});
