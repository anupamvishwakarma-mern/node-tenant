/**
 * deleteTenant(idOrSlug, { deleteData: true }) against a REAL MongoDB.
 * Skipped unless TENANT_TEST_MONGO_URI is set. Throwaway database, dropped at the end.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import mongoose from 'mongoose';
import { randomUUID } from 'node:crypto';
import { createTenant, type StorageAdapter, type Tenant } from '@node-tenant/tenant-core';
import { tenantIdPlugin } from '../index.js';

const URI = process.env['TENANT_TEST_MONGO_URI'];
const DB = `nt_delete_data_it_${process.pid}`;

function memoryStorage(): StorageAdapter {
  const tenants = new Map<string, Tenant>();
  const notUsed = async (): Promise<never> => { throw new Error('not used'); };
  return {
    async createTenant(data) { const t = { id: randomUUID(), ...data }; tenants.set(t.id, t); return t; },
    async getTenant(id) { return tenants.get(id) ?? null; },
    async getTenantBySlug(slug) { return [...tenants.values()].find((t) => t.slug === slug) ?? null; },
    async updateTenant(id, data) { const t = { ...tenants.get(id)!, ...data }; tenants.set(id, t); return t; }, // deleteData stops the tenant first
    async deleteTenant(id) { tenants.delete(id); },
    async listTenants() { return [...tenants.values()]; },
    createOrganization: notUsed, getOrganization: notUsed, updateOrganization: notUsed,
    deleteOrganization: notUsed, listOrganizations: notUsed,
    createDomain: notUsed, getDomainByHost: async () => null, deleteDomain: notUsed,
    createRelationship: notUsed, getRelationships: notUsed, deleteRelationship: notUsed,
    createResourceShare: notUsed, getResourceShares: async () => [], deleteResourceShare: notUsed,
    async createAuditLog(data) { return { id: randomUUID(), createdAt: new Date(), ...data }; },
    listAuditLogs: async () => [],
  };
}

describe.skipIf(!URI)('deleteTenant({ deleteData: true }) — real MongoDB', () => {
  let conn: mongoose.Connection;
  let User: mongoose.Model<any>;
  let Order: mongoose.Model<any>;
  let Invoice: mongoose.Model<any>;

  beforeAll(async () => {
    conn = await mongoose.createConnection(URI!, { dbName: DB }).asPromise();
    const userSchema = new mongoose.Schema({ name: String });
    userSchema.plugin(tenantIdPlugin);
    const orderSchema = new mongoose.Schema({ total: Number });
    orderSchema.plugin(tenantIdPlugin, { strict: false }); // admin-style model is cleaned too
    User = conn.model('User', userSchema);
    Order = conn.model('Order', orderSchema);
    const invoiceSchema = new mongoose.Schema({ amount: Number });
    invoiceSchema.plugin(tenantIdPlugin, { deleteWithTenant: false }); // must be kept (accounting)
    Invoice = conn.model('Invoice', invoiceSchema);
  });

  afterAll(async () => {
    await conn?.dropDatabase();
    await conn?.close();
  });

  async function seed() {
    await conn.db!.collection('users').deleteMany({});
    await conn.db!.collection('orders').deleteMany({});
    await conn.db!.collection('invoices').deleteMany({});
    const tenant = createTenant({ storage: memoryStorage() });
    await tenant.addTenant({ name: 'Acme', slug: 'acme' });
    await tenant.addTenant({ name: 'Globex', slug: 'globex' });
    await tenant.runAsTenant('acme', async () => {
      await User.create({ name: 'Rahul' });
      await Order.create({ total: 10 });
    });
    await tenant.runAsTenant('globex', async () => {
      await User.insertMany([{ name: 'Priya' }, { name: 'Amit' }]);
      await Order.create({ total: 20 });
      await Invoice.create({ amount: 99 });
    });
    return tenant;
  }
  const count = (c: string) => conn.db!.collection(c).countDocuments();

  it("deletes the tenant's documents in every tenantIdPlugin model, then the tenant", async () => {
    const tenant = await seed();
    const result = await tenant.deleteTenant('globex', { deleteData: true });
    expect(result.deletedDocuments).toBe(3);
    expect(await tenant.getTenant('globex')).toBeNull();
    expect(await count('users')).toBe(1); // Rahul (acme) stays
    expect(await count('orders')).toBe(1);
    expect(await count('invoices')).toBe(1); // deleteWithTenant: false → kept
    const left = await conn.db!.collection('users').findOne({});
    expect(left?.['name']).toBe('Rahul');
  });

  it('default (no deleteData) keeps the documents — old behaviour', async () => {
    const tenant = await seed();
    const result = await tenant.deleteTenant('globex');
    expect(result.deletedDocuments).toBe(0);
    expect(await tenant.getTenant('globex')).toBeNull();
    expect(await count('users')).toBe(3);
  });
});
