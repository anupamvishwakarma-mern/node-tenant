import { describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import { createTenant, type StorageAdapter, type Tenant } from '@node-tenant/tenant-core';
import { createConnectionPool } from '../index.js';

const URI = process.env['TENANT_TEST_MONGO_URI'];

describe.skipIf(!URI)('createConnectionPool on a real server', () => {
  it('deleteData drops the tenant database, and maxConnections closes the oldest connection', async () => {
    const prefix = `pool${Date.now().toString(36)}_`;
    const getConnection = createConnectionPool(URI!, prefix, {}, { maxConnections: 1 });
    const rows = new Map<string, Tenant>();
    const storage = {
      async createTenant(data: Omit<Tenant, 'id' | 'createdAt' | 'updatedAt'>) {
        const row = { ...data, id: 't1', createdAt: new Date(), updatedAt: new Date() };
        rows.set(row.id, row);
        return row;
      },
      async getTenant(id: string) { return rows.get(id) ?? null; },
      async getTenantBySlug(slug: string) { return [...rows.values()].find((t) => t.slug === slug) ?? null; },
      async updateTenant(id: string, data: Partial<Tenant>) { const row = { ...rows.get(id)!, ...data }; rows.set(id, row); return row; },
      async deleteTenant(id: string) { rows.delete(id); },
      async listTenants() { return [...rows.values()]; },
      async createAuditLog() {},
    } as unknown as StorageAdapter;
    const tenant = createTenant({ strategy: 'database', storage });
    const t = await tenant.addTenant({ name: 'Shop', slug: 'shop' });
    const first = await getConnection('shop').asPromise();
    await first.collection('secrets').insertOne({ old: true });

    await getConnection('other').asPromise();
    await new Promise((r) => setTimeout(r, 200));
    expect(first.readyState).toBe(mongoose.ConnectionStates.disconnected);

    await tenant.deleteTenant(t.id, { deleteData: true });
    const again = await getConnection('shop').asPromise();
    expect(await again.collection('secrets').countDocuments()).toBe(0);
    await again.close();
  }, 30_000);
});
