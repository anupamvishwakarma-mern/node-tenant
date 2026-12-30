// Phase 1 security suite on a REAL MongoDB through Mongoose.
// Opt-in: TENANT_TEST_MONGO_URI=mongodb://127.0.0.1:27017 (a throwaway database is created and dropped).
// The models are PLAIN Mongoose models with a tenantId field (no tenantIdPlugin), so the
// gateway's own scoping is the only guard.
import { Schema } from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTenantAI } from '../gateway.js';
import { connectMongoose as connect, makeMongooseBackend as makeBackend, MONGO_URI as URI } from './backends.js';
import { makeTenantSetup } from './helpers.js';
import { defineSecuritySuite } from './security-suite.js';

defineSecuritySuite({ describe, it, expect, beforeAll, afterAll }, makeBackend, !URI, { label: 'mongoose' });

describe.skipIf(!URI)('mongoose writes keep the schema rules', () => {
  it('an approved update runs validators (min, enum, required)', async () => {
    const db = await connect();
    try {
      const Item = db.conn.model(
        'Item',
        new Schema({ tenantId: String, name: { type: String, required: true }, price: { type: Number, min: 1 }, state: { type: String, enum: ['new', 'sold'] } }),
      );
      const { tenant, acme } = await makeTenantSetup();
      const ai = createTenantAI({ tenant, models: [Item], writes: { allow: { Item: { update: ['name', 'price', 'state'] } } } });
      const doc = await Item.create({ tenantId: acme.id, name: 'Pen', price: 10, state: 'new' });
      const user = { id: 'w', permission: 'write' as const };
      for (const values of [{ price: -500 }, { state: 'broken' }, { name: null }]) {
        const action = await tenant.runAsTenant('acme', () => ai.propose({ model: 'Item', action: 'update', id: String(doc._id), values }, { user }));
        await expect(tenant.runAsTenant('acme', () => ai.approve(action.id, { user }))).rejects.toMatchObject({ code: 'INVALID_PLAN' });
      }
      expect(await Item.findById(doc._id).lean()).toMatchObject({ name: 'Pen', price: 10, state: 'new' });
    } finally {
      await db.conn.dropDatabase();
      await db.conn.close();
    }
  });
});

describe.skipIf(!URI)('mongoose discovery', () => {
  it('maps schema paths and refs; hides select:false paths; refuses a model without tenantId', async () => {
    const db = await connect();
    try {
      const Secretive = db.conn.model('Secretive', new Schema({ tenantId: String, title: String, internal: { type: String, select: false }, meta: Schema.Types.Mixed }));
      const { tenant } = await makeTenantSetup();
      const ai = createTenantAI({ tenant, models: [db.User, db.Order, Secretive] });
      const preview = ai.preview();
      expect(preview).toContain('fields:    name:string, email:string, age:number, phone:string, createdAt:date, id:id');
      expect(preview).toContain('hidden:    tenantId, passwordHash, apiKey, __v');
      expect(preview).toContain('relations: user -> User');
      expect(preview).toMatch(/Secretive[\s\S]*hidden: {4}tenantId, internal, meta, __v/);
      expect(() => createTenantAI({ tenant, models: [db.User, db.Country] })).toThrow(/Model 'Country' has no tenantId field/);
    } finally {
      await db.conn.dropDatabase();
      await db.conn.close();
    }
  });
});
