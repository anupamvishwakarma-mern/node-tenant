/**
 * An update must not take the new tenantId from another field of the document.
 * Needs a real MongoDB: skipped unless TENANT_TEST_MONGO_URI is set. Throwaway database, dropped at the end.
 */
import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import mongoose from 'mongoose';
import { TenantContextManager } from '@node-tenant/tenant-core';
import { tenantIdPlugin } from '../index.js';

const URI = process.env['TENANT_TEST_MONGO_URI'];
const as = <T>(id: string, fn: () => Promise<T>) =>
  TenantContextManager.run({ id, slug: id, strategy: 'tenantId', config: {} }, fn);

describe.skipIf(!URI)('tenantIdPlugin — updates that copy a value into tenantId', () => {
  const m = new mongoose.Mongoose();
  const schema = new m.Schema({ text: String, title: String, extra: Object });
  schema.plugin(tenantIdPlugin);
  const Note = m.model('Note', schema) as mongoose.Model<any>;
  const rename = { $rename: { text: 'tenantId' } };
  const replace = (stage: object) => [stage] as any;
  const opts = { updatePipeline: true } as object; // Mongoose 9 asks for it, Mongoose 8 ignores it

  beforeEach(async () => {
    if (m.connection.readyState !== 1) await m.connect(URI!, { dbName: `move_tenant_${process.pid}` });
    await Note.collection.deleteMany({});
    await as('t1', async () => { await Note.create({ text: 't2', extra: { tenantId: 't2' } }); });
  });
  afterAll(async () => {
    if (!URI) return;
    await m.connection.dropDatabase();
    await m.disconnect();
  });

  it.each<[string, () => PromiseLike<unknown>]>([
    ['updateOne $rename', () => Note.updateOne({}, rename)],
    ['updateMany $rename', () => Note.updateMany({}, rename)],
    ['findOneAndUpdate $rename', () => Note.findOneAndUpdate({}, rename)],
    ['bulkWrite $rename', () => Note.bulkWrite([{ updateOne: { filter: {}, update: rename } }] as any)],
    ['updateOne $replaceRoot', () => Note.updateOne({}, replace({ $replaceRoot: { newRoot: '$extra' } }), opts)],
    ['findOneAndUpdate $replaceWith', () => Note.findOneAndUpdate({}, replace({ $replaceWith: '$extra' }), opts)],
    ['bulkWrite $replaceRoot', () => Note.bulkWrite([{ updateOne: { filter: {}, update: replace({ $replaceRoot: { newRoot: '$extra' } }) } }] as any)],
  ])('%s is refused and the document stays', async (_name, update) => {
    const error = await as('t1', async () => { await update(); }).then(() => 'no error', (e: Error) => e.message);
    expect((await Note.collection.find().toArray()).map((d) => d['tenantId'])).toEqual(['t1']);
    expect(error).toContain('Refusing');
  });

  it('save() cannot change another tenant’s document, even when tenantId is not loaded', async () => {
    const theirs = await as('t2', async () => await Note.create({ text: 'secret' }));
    const skip = { validateBeforeSave: false };
    await as('t1', async () => {
      const fake = new Note({ _id: theirs._id, text: 'HACKED' });
      fake.isNew = false;
      await expect(fake.save(skip)).rejects.toThrow();
    });
    const partial = await as('t2', async () => await Note.findById(theirs._id).select('text'));
    partial.text = 'HACKED';
    await expect(as('t1', async () => { await partial.save(); })).rejects.toThrow();
    expect(await Note.collection.findOne({ _id: theirs._id })).toMatchObject({ tenantId: 't2', text: 'secret' });
    // the owner can save the same document, with and without the field loaded
    await as('t2', async () => {
      const own = await Note.findById(theirs._id).select('text');
      own.text = 'one';
      await own.save();
      own.text = 'two';
      await own.save();
      const loaded = await Note.findById(theirs._id);
      loaded.tenantId = undefined;
      await expect(loaded.save(skip)).rejects.toThrow(/Refusing to remove/);
    });
    expect(await Note.collection.findOne({ _id: theirs._id })).toMatchObject({ tenantId: 't2', text: 'two' });
  });

  it('pipelines cannot remove or damage tenantId', async () => {
    await as('t1', async () => {
      await expect(Note.updateMany({}, replace({ $project: { text: 1 } }), opts)).rejects.toThrow(/Refusing/);
      await expect(Note.updateMany({}, replace({ $set: { 'tenantId.x': 'q' } }), opts)).rejects.toThrow(/Refusing/);
      await Note.updateMany({}, replace({ $project: { extra: 0 } }), opts);
    });
    expect(await Note.collection.findOne({})).toMatchObject({ tenantId: 't1', text: 't2' });
  });

  it('other renames and pipelines still work', async () => {
    await as('t1', async () => {
      await Note.updateOne({}, { $rename: { text: 'title' } });
      await Note.updateOne({}, replace({ $set: { text: { $concat: ['$title', '!'] } } }), opts);
    });
    expect(await Note.collection.findOne({})).toMatchObject({ tenantId: 't1', title: 't2', text: 't2!' });
  });
});
