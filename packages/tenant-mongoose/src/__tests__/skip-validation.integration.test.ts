/**
 * save({ validateBeforeSave: false }) must stay tenant-safe. Needs a real MongoDB:
 * skipped unless TENANT_TEST_MONGO_URI is set. Throwaway database, dropped at the end.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import mongoose from 'mongoose';
import { TenantContextManager } from '@node-tenant/tenant-core';
import { tenantIdPlugin } from '../index.js';

const URI = process.env['TENANT_TEST_MONGO_URI'];
const as = <T>(id: string, fn: () => Promise<T>) =>
  TenantContextManager.run({ id, slug: id, strategy: 'tenantId', config: {} }, fn);

describe.skipIf(!URI)('tenantIdPlugin — save({ validateBeforeSave: false })', () => {
  const m = new mongoose.Mongoose();
  const schema = new m.Schema({ text: String });
  schema.plugin(tenantIdPlugin);
  const Note = m.model('Note', schema);
  const skip = { validateBeforeSave: false };

  beforeAll(async () => {
    if (URI) await m.connect(URI, { dbName: `skip_validation_${process.pid}` });
  });
  afterAll(async () => {
    if (!URI) return;
    await m.connection.dropDatabase();
    await m.disconnect();
  });

  it('stamps tenantId on a new document', async () => {
    const doc = new Note({ text: 'new' });
    await as('t1', async () => { await doc.save(skip); });
    expect(await Note.collection.findOne({ _id: doc._id })).toMatchObject({ tenantId: 't1' });
  });

  it('refuses to save without a tenant', async () => {
    await expect(new Note({ text: 'x' }).save(skip)).rejects.toThrow('without a tenant context');
  });

  it("refuses another tenant's id and another tenant's document", async () => {
    await expect(as('t1', () => new Note({ text: 'x', tenantId: 't2' }).save(skip))).rejects.toThrow('Refusing to write');
    const doc = await as('t1', () => Note.create({ text: 'mine' }));
    doc.text = 'stolen';
    await expect(as('t2', () => doc.save(skip))).rejects.toThrow('Refusing to write');
    expect(await Note.collection.findOne({ _id: doc._id })).toMatchObject({ text: 'mine', tenantId: 't1' });
  });

  it('a normal save still works', async () => {
    const doc = await as('t1', () => Note.create({ text: 'a' }));
    doc.text = 'b';
    await as('t1', async () => { await doc.save(); });
    expect(await Note.collection.findOne({ _id: doc._id })).toMatchObject({ text: 'b', tenantId: 't1' });
  });
});
