/**
 * Integration tests against a REAL MongoDB.
 * Skipped unless TENANT_TEST_MONGO_URI is set, e.g.
 *   TENANT_TEST_MONGO_URI=mongodb://127.0.0.1:27017 pnpm --filter @node-tenant/tenant-mongoose test
 * Uses a throwaway database (dropped at the end).
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import mongoose from 'mongoose';
import { TenantContextManager } from '@node-tenant/tenant-core';
import { tenantIdPlugin } from '../index.js';

const URI = process.env['TENANT_TEST_MONGO_URI'];
const DB = `node_tenant_it_${process.pid}_${Date.now()}`;

// `async () => await fn()` — a Mongoose Query is lazy; it must be awaited INSIDE the context.
const asTenant = <T>(id: string, fn: () => PromiseLike<T>): Promise<T> =>
  TenantContextManager.run({ id, slug: id, strategy: 'tenantId', config: {} }, async () => await fn());

describe.skipIf(!URI)('tenantIdPlugin — real MongoDB', () => {
  let conn: mongoose.Connection;
  let Note: mongoose.Model<{ text: string; n?: number; tenantId?: string }>;

  beforeAll(async () => {
    conn = await mongoose.createConnection(URI!, { dbName: DB }).asPromise();
    const schema = new mongoose.Schema({ text: String, n: Number });
    schema.plugin(tenantIdPlugin);
    Note = conn.model('Note', schema) as any;
    await Note.init();
  });

  afterAll(async () => {
    await conn?.dropDatabase();
    await conn?.close();
  });

  it('isolates create/find/count/update/delete/aggregate/insertMany per tenant', async () => {
    await asTenant('a', () => Note.create({ text: 'a1', n: 1 }));
    await asTenant('a', () => Note.insertMany([{ text: 'a2', n: 2 }, { text: 'a3', n: 3 }]));
    await asTenant('b', () => Note.create({ text: 'b1', n: 10 }));

    expect(await asTenant('a', () => Note.countDocuments())).toBe(3);
    expect(await asTenant('b', () => Note.countDocuments())).toBe(1);
    expect((await asTenant('b', () => Note.find().lean())).map((d) => d.text)).toEqual(['b1']);

    // b cannot read, update or delete a's documents
    expect(await asTenant('b', () => Note.findOne({ text: 'a1' }))).toBeNull();
    const upd = await asTenant('b', () => Note.updateMany({}, { $set: { text: 'hacked' } }));
    expect(upd.modifiedCount).toBe(1);
    const del = await asTenant('b', () => Note.deleteMany({ text: 'a2' }));
    expect(del.deletedCount).toBe(0);

    const sum = await asTenant('a', () =>
      Note.aggregate<{ total: number }>([{ $group: { _id: null, total: { $sum: '$n' } } }]),
    );
    expect(sum[0]?.total).toBe(6);

    // raw view: every stored document carries the right tenantId
    const raw = await conn.db!.collection('notes').find().toArray();
    expect(raw.filter((d) => d['tenantId'] === 'a')).toHaveLength(3);
    expect(raw.filter((d) => d['tenantId'] === 'b').map((d) => d['text'])).toEqual(['hacked']);
  });

  it('refuses insertMany with another tenant id', async () => {
    await expect(
      asTenant('a', () => Note.insertMany([{ text: 'x', tenantId: 'b' }])),
    ).rejects.toThrow(/Refusing/);
  });

  it('insertMany with { lean: true } (skips validation) still stamps and guards tenantId', async () => {
    await conn.db!.collection('notes').deleteMany({});
    await asTenant('b', () => Note.insertMany([{ text: 'lean-b' }], { lean: true }));
    const doc = await conn.db!.collection('notes').findOne({ text: 'lean-b' });
    expect(doc?.['tenantId']).toBe('b');
    await expect(
      asTenant('b', () => Note.insertMany([{ text: 'x', tenantId: 'a' }], { lean: true })),
    ).rejects.toThrow(/Refusing/);
  });

  describe('bulkWrite()', () => {
    const seed = async () => {
      await conn.db!.collection('notes').deleteMany({});
      await asTenant('a', () => Note.insertMany([{ text: 'a1', n: 1 }, { text: 'a2', n: 2 }]));
      await asTenant('b', () => Note.create({ text: 'b1', n: 10 }));
    };
    const raw = () => conn.db!.collection('notes').find({}, { projection: { _id: 0, text: 1, tenantId: 1 } }).sort({ text: 1 }).toArray();

    it("tenant b's bulk updates and deletes never touch tenant a's documents", async () => {
      await seed();
      await asTenant('b', () =>
        Note.bulkWrite([
          { updateMany: { filter: {}, update: { $set: { text: 'hacked' } } } },
          { updateOne: { filter: { text: 'a1' }, update: { $set: { text: 'hacked-a1' } } } },
          { deleteMany: { filter: { text: 'a2' } } },
          { deleteOne: { filter: { text: 'a1' } } },
          { replaceOne: { filter: { text: 'a1' }, replacement: { text: 'replaced' } } },
        ]),
      );
      expect(await raw()).toEqual([
        { text: 'a1', tenantId: 'a' },
        { text: 'a2', tenantId: 'a' },
        { text: 'hacked', tenantId: 'b' },
      ]);
    });

    it('bulk inserts, upserts and replacements get the current tenantId', async () => {
      await seed();
      await asTenant('b', () =>
        Note.bulkWrite([
          { insertOne: { document: { text: 'b2' } } },
          { updateOne: { filter: { text: 'b3' }, update: { $set: { n: 3 } }, upsert: true } },
          { replaceOne: { filter: { text: 'b1' }, replacement: { text: 'b1-new' } } },
        ]),
      );
      const docs = await raw();
      for (const t of ['b1-new', 'b2', 'b3']) expect(docs.find((d) => d['text'] === t)?.['tenantId']).toBe('b');
      expect(docs.filter((d) => d['tenantId'] === 'a')).toHaveLength(2);
    });

    it('refuses bulk writes that set another tenant id', async () => {
      await seed();
      for (const op of [
        { insertOne: { document: { text: 'x', tenantId: 'a' } } },
        { updateMany: { filter: {}, update: { $set: { tenantId: 'a' } } } },
        { updateOne: { filter: {}, update: { $unset: { tenantId: 1 } } } },
        { replaceOne: { filter: {}, replacement: { text: 'x', tenantId: 'a' } } },
      ]) {
        await expect(asTenant('b', () => Note.bulkWrite([op as any]))).rejects.toThrow(/Refusing/);
      }
      expect(await raw()).toHaveLength(3);
    });

    it('refuses bulkWrite outside a tenant context (strict)', async () => {
      await expect(Note.bulkWrite([{ deleteMany: { filter: {} } }])).rejects.toThrow(/without a tenant context/);
    });
  });
});
