/**
 * Unit tests — no MongoDB needed.
 * `bufferCommands = false` makes Mongoose fail right AFTER middleware has run,
 * so we can inspect the final filter / pipeline without a database.
 */
import { describe, it, expect } from 'vitest';
import mongoose from 'mongoose';
import { TenantContextManager, type TenantContext } from '@node-tenant/tenant-core';
import { tenantIdPlugin } from '../index.js';

const ctx = (id: string): TenantContext => ({ id, slug: id, strategy: 'tenantId', config: {} });
const asTenant = <T>(id: string, fn: () => Promise<T>) => TenantContextManager.run(ctx(id), fn);
const NOT_CONNECTED = /before initial connection/;

let n = 0;
function makeModel(options?: Parameters<typeof tenantIdPlugin>[1]) {
  const m = new mongoose.Mongoose();
  m.set('bufferCommands', false);
  const schema = new m.Schema({ text: String });
  schema.plugin(tenantIdPlugin, options);
  return m.model(`Note${n++}`, schema);
}

/**
 * Run a query, expect the "not connected" error (proves middleware passed) and
 * return the query wrapped in an object (a Query is a thenable — returning it
 * directly from an async function would execute it again).
 */
async function run<Q extends { exec(): Promise<unknown> }>(q: Q): Promise<{ q: any }> {
  await expect(q.exec()).rejects.toThrow(NOT_CONNECTED);
  return { q };
}

describe('tenantIdPlugin', () => {
  it('adds a required, indexed tenantId field', () => {
    const Note = makeModel();
    const path = Note.schema.path('tenantId') as any;
    expect(path).toBeTruthy();
    expect(path.isRequired).toBe(true);
    expect(path.options.index).toBe(true);
  });

  it('supports a custom field name', async () => {
    const Note = makeModel({ field: 'orgId' });
    expect(Note.schema.path('orgId')).toBeTruthy();
    const { q } = await asTenant('t1', () => run(Note.find()));
    expect(q.getFilter()).toEqual({ orgId: 't1' });
  });

  it.each([
    ['find', (M: any) => M.find({ text: 'hi' })],
    ['findOne', (M: any) => M.findOne({ text: 'hi' })],
    ['countDocuments', (M: any) => M.countDocuments({ text: 'hi' })],
    ['updateOne', (M: any) => M.updateOne({ text: 'hi' }, { $set: { text: 'yo' } })],
    ['updateMany', (M: any) => M.updateMany({ text: 'hi' }, { $set: { text: 'yo' } })],
    ['deleteOne', (M: any) => M.deleteOne({ text: 'hi' })],
    ['deleteMany', (M: any) => M.deleteMany({ text: 'hi' })],
    ['findOneAndUpdate', (M: any) => M.findOneAndUpdate({ text: 'hi' }, { text: 'yo' })],
    ['findOneAndDelete', (M: any) => M.findOneAndDelete({ text: 'hi' })],
  ])('scopes %s() to the current tenant', async (_op, build) => {
    const Note = makeModel();
    const { q } = await asTenant('tenant-a', () => run(build(Note)));
    expect(q.getFilter()).toEqual({ text: 'hi', tenantId: 'tenant-a' });
  });

  it('refuses a filter on another tenant, in every form', async () => {
    const Note = makeModel();
    for (const tenantId of ['tenant-b', null, '', { $ne: 'tenant-a' }, { $in: ['tenant-a', 'tenant-b'] }, { $in: [] }, { $exists: true }]) {
      await asTenant('tenant-a', async () => {
        await expect(Note.find({ tenantId } as any).exec()).rejects.toThrow(/Refusing a filter/);
        await expect(Note.deleteMany({ tenantId } as any).exec()).rejects.toThrow(/Refusing a filter/);
        await expect(Note.bulkWrite([{ deleteMany: { filter: { tenantId } as any } }])).rejects.toThrow(/Refusing a filter/);
      });
    }
    await asTenant('tenant-a', () => expect(Note.find().where('tenantId').equals('tenant-b').exec()).rejects.toThrow(/Refusing a filter/));
  });

  it('accepts a filter on the current tenant', async () => {
    const Note = makeModel();
    for (const tenantId of ['tenant-a', undefined, { $eq: 'tenant-a' }, { $in: ['tenant-a'] }]) {
      const { q } = await asTenant('tenant-a', () => run(Note.find({ tenantId } as any)));
      expect(q.getFilter()).toEqual({ tenantId: 'tenant-a' });
    }
  });

  it('scopes aggregate() with a leading $match', async () => {
    const Note = makeModel();
    const agg = Note.aggregate([{ $group: { _id: null, c: { $sum: 1 } } }]);
    await asTenant('tenant-a', () => run(agg));
    expect(agg.pipeline()[0]).toEqual({ $match: { tenantId: 'tenant-a' } });
  });

  it('stamps tenantId on replace operations', async () => {
    const Note = makeModel();
    const { q } = await asTenant('tenant-a', () => run(Note.replaceOne({ text: 'hi' }, { text: 'new' })));
    expect(q.getUpdate()).toMatchObject({ text: 'new', tenantId: 'tenant-a' });
  });

  it('refuses to move a document to another tenant via update', async () => {
    const Note = makeModel();
    await asTenant('tenant-a', async () => {
      await expect(Note.updateOne({}, { $set: { tenantId: 'tenant-b' } }).exec()).rejects.toThrow(/Refusing/);
      await expect(Note.updateOne({}, { $unset: { tenantId: 1 } }).exec()).rejects.toThrow(/Refusing/);
    });
  });

  it('refuses estimatedDocumentCount() (cannot be scoped)', async () => {
    const Note = makeModel();
    await asTenant('tenant-a', async () => {
      await expect(Note.estimatedDocumentCount().exec()).rejects.toThrow(/countDocuments/);
    });
  });

  it('sets tenantId on new documents during validation', async () => {
    const Note = makeModel();
    const doc = new Note({ text: 'hello' });
    await asTenant('tenant-a', () => doc.validate());
    expect(doc.get('tenantId')).toBe('tenant-a');
  });

  it('rejects a new document that belongs to another tenant', async () => {
    const Note = makeModel();
    const doc = new Note({ text: 'hello', tenantId: 'tenant-b' });
    await expect(asTenant('tenant-a', () => doc.validate())).rejects.toThrow(/Refusing/);
  });

  describe('outside a tenant context', () => {
    it('strict (default): queries throw', async () => {
      const Note = makeModel();
      await expect(Note.find().exec()).rejects.toThrow(/without a tenant context/);
      await expect(Note.aggregate([]).exec()).rejects.toThrow(/without a tenant context/);
    });

    it('strict (default): saving throws', async () => {
      const Note = makeModel();
      await expect(new Note({ text: 'x' }).validate()).rejects.toThrow(/without a tenant context/);
    });

    it('strict: false lets admin code query all tenants (no filter added)', async () => {
      const Note = makeModel({ strict: false });
      const { q } = await run(Note.find({ text: 'hi' }));
      expect(q.getFilter()).toEqual({ text: 'hi' });
    });
  });

  it('isolates concurrent tenant contexts', async () => {
    const Note = makeModel();
    const filters = await Promise.all(
      ['a', 'b', 'c', 'd'].map((id) =>
        asTenant(id, async () => {
          await new Promise((r) => setTimeout(r, Math.random() * 10));
          return (await run(Note.find())).q.getFilter();
        }),
      ),
    );
    expect(filters).toEqual([{ tenantId: 'a' }, { tenantId: 'b' }, { tenantId: 'c' }, { tenantId: 'd' }]);
  });
});

describe('hook signatures (regression)', () => {
  it('insertMany and bulkWrite hooks declare 3 parameters so Mongoose 8 passes them arguments', () => {
    const m = new mongoose.Mongoose();
    const schema = new m.Schema({ text: String });
    schema.plugin(tenantIdPlugin);
    const pres = (schema as any).s.hooks._pres as Map<string, Array<{ fn: (...a: unknown[]) => unknown }>>;
    for (const name of ['insertMany', 'bulkWrite']) {
      const fns = pres.get(name) ?? [];
      expect(fns.length, name).toBeGreaterThan(0);
      for (const h of fns) expect(h.fn.length, name).toBe(3);
    }
  });
});

describe('bulkWrite() scoping (no database)', () => {
  it('adds tenantId to every filter and stamps inserts / replacements', async () => {
    const Note = makeModel();
    const ops: any[] = [
      { insertOne: { document: { text: 'n' } } },
      { updateMany: { filter: { text: 'x' }, update: { $set: { text: 'y' } } } },
      { replaceOne: { filter: {}, replacement: { text: 'r' } } },
      { deleteMany: { filter: { tenantId: 't1' } } },
    ];
    await expect(asTenant('t1', () => Note.bulkWrite(ops))).rejects.toThrow(NOT_CONNECTED);
    expect(ops[0].insertOne.document.tenantId).toBe('t1');
    expect(ops[1].updateMany.filter).toEqual({ text: 'x', tenantId: 't1' });
    expect(ops[2].replaceOne.replacement).toMatchObject({ text: 'r', tenantId: 't1' });
    expect(ops[2].replaceOne.filter).toEqual({ tenantId: 't1' });
    expect(ops[3].deleteMany.filter).toEqual({ tenantId: 't1' });
  });

  it('refuses update pipelines and operators that touch tenantId', async () => {
    const Note = makeModel();
    for (const update of [[{ $set: { tenantId: 'x' } }], { $rename: { tenantId: 'old' } }, { $unset: { tenantId: 1 } }]) {
      await expect(
        asTenant('t1', () => Note.bulkWrite([{ updateOne: { filter: {}, update } } as any])),
      ).rejects.toThrow(/Refusing/);
    }
  });

  it('strict: false + no tenant leaves ops untouched (admin models)', async () => {
    const Note = makeModel({ strict: false });
    const ops: any[] = [{ deleteMany: { filter: { text: 'x' } } }];
    await expect(Note.bulkWrite(ops)).rejects.toThrow(NOT_CONNECTED);
    expect(ops[0].deleteMany.filter).toEqual({ text: 'x' });
  });
});

describe('deleteWithTenant registration', () => {
  it('remembers compiled models (default) and skips deleteWithTenant: false', async () => {
    const { getTenantIdPluginModels } = await import('../index.js');
    const keep = makeModel();
    const skip = makeModel({ deleteWithTenant: false });
    const models = getTenantIdPluginModels();
    expect(models).toContain(keep);
    expect(models).not.toContain(skip);
  });
});
