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
