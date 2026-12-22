/**
 * The old manual adapter against a REAL MySQL. Skipped unless TENANT_TEST_MYSQL_URL is set (see contract.test.ts).
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import type { Pool, PoolConnection } from 'mysql2/promise';
import type { Tenant } from '@node-tenant/tenant-core';
import { createMySQLDatabaseAdapter } from '../index.js';

const URL_ = process.env['TENANT_TEST_MYSQL_URL'];
const migrationsFolder = fileURLToPath(new URL('../../test/migrations', import.meta.url));
const tenant: Tenant = { id: '1', name: 'Legacy', slug: `legacy_${process.pid}`, strategy: 'database', status: 'active', config: {} };
const tenantDb = `tenant_${tenant.slug}`;

describe.skipIf(!URL_)('createMySQLDatabaseAdapter (legacy) on MySQL', () => {
  let adminPool: Pool;
  let adminDb: string;
  const currentDb = async (c: Pool | PoolConnection) =>
    ((await c.query('SELECT DATABASE() AS name'))[0] as Array<{ name: string }>)[0]!.name;

  beforeAll(async () => {
    adminPool = mysql.createPool({ uri: URL_!, connectionLimit: 1 }); // 1 = every call reuses the same connection
    adminDb = await currentDb(adminPool);
    await createMySQLDatabaseAdapter({ adminPool }).createTenantDatabase(tenant);
  });
  afterAll(async () => {
    if (!adminPool) return;
    await createMySQLDatabaseAdapter({ adminPool }).deleteTenantDatabase(tenant);
    await adminPool.end();
  });

  it('switchTenant() returns a connection on the tenant database', async () => {
    const conn = (await createMySQLDatabaseAdapter({ adminPool }).switchTenant(tenant)) as PoolConnection;
    expect(await currentDb(conn)).toBe(tenantDb);
    conn.release();
    // The admin pool must not hand out a connection that still points at a tenant.
    expect(await currentDb(adminPool)).toBe(adminDb);
  });

  it('migrateTenant() and seedTenant() run in the tenant database, not in the admin one', async () => {
    const adapter = createMySQLDatabaseAdapter({ adminPool });
    await adapter.migrateTenant(tenant, migrationsFolder);
    expect(await currentDb(adminPool)).toBe(adminDb);

    let seeded = '';
    await adapter.seedTenant(tenant, async (c) => { seeded = await currentDb(c as PoolConnection); });
    expect(seeded).toBe(tenantDb);
    expect(await currentDb(adminPool)).toBe(adminDb);

    const [rows] = await adminPool.query('SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = ?', [tenantDb]);
    expect(Number((rows as Array<{ n: number }>)[0]!.n)).toBeGreaterThan(0);
  });

  it('a missing tenant database gives the connection back to the pool', async () => {
    const adapter = createMySQLDatabaseAdapter({ adminPool });
    await expect(adapter.switchTenant({ ...tenant, slug: 'does_not_exist' })).rejects.toThrow(/Unknown database/);
    expect(await currentDb(adminPool)).toBe(adminDb); // would hang if the only connection was lost
  });

  it('keeps the connection of a tenant pool open after release()', async () => {
    const tenantPool = mysql.createPool({ uri: URL_!, connectionLimit: 1 });
    try {
      const adapter = createMySQLDatabaseAdapter({ adminPool, getTenantPool: () => tenantPool });
      const first = (await adapter.switchTenant(tenant)) as PoolConnection;
      const id = first.threadId;
      first.release();
      const second = (await adapter.switchTenant(tenant)) as PoolConnection;
      expect(second.threadId).toBe(id);
      second.release();
    } finally {
      await tenantPool.end();
    }
  });
});
