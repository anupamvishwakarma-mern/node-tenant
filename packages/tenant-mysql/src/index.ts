import type { Pool } from 'mysql2/promise';
import { assertValidTenantSlug, type DatabaseAdapter, type Tenant } from '@node-tenant/tenant-core';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

export interface MySQLDatabaseAdapterOptions {
  adminPool: Pool;
  getTenantPool?: (slug: string) => Pool;
}

/**
 * ADVANCED / manual wiring. Most apps should use `createMysqlAdapter({ connection })`.
 *
 * MySQL / MariaDB DatabaseAdapter.
 *
 * Supports tenantId and database strategies.
 * MySQL does not have schemas separate from databases, so "schema" strategy
 * maps to a separate database (same as "database" strategy in MySQL).
 */
export function createMySQLDatabaseAdapter(options: MySQLDatabaseAdapterOptions): DatabaseAdapter {
  const { adminPool, getTenantPool } = options;

  return {
    async createTenantDatabase(tenant: Tenant): Promise<void> {
      assertValidTenantSlug(tenant.slug); // never interpolate an unsafe slug into SQL
      await adminPool.execute(`CREATE DATABASE IF NOT EXISTS \`tenant_${tenant.slug}\``);
    },

    async deleteTenantDatabase(tenant: Tenant): Promise<void> {
      assertValidTenantSlug(tenant.slug); // never interpolate an unsafe slug into SQL
      await adminPool.execute(`DROP DATABASE IF EXISTS \`tenant_${tenant.slug}\``);
    },

    async switchTenant(tenant: Tenant) {
      assertValidTenantSlug(tenant.slug); // never interpolate an unsafe slug into SQL
      const pool = getTenantPool?.(tenant.slug) ?? adminPool;
      const conn = await pool.getConnection();
      await conn.execute(`USE \`tenant_${tenant.slug}\``);
      return conn;
    },

    async migrateTenant(tenant: Tenant, migrationPath?: string): Promise<void> {
      assertValidTenantSlug(tenant.slug); // never interpolate an unsafe slug into SQL
      if (!migrationPath) throw new Error('migrationPath required');
      const pool = getTenantPool?.(tenant.slug) ?? adminPool;
      const conn = await pool.getConnection();
      try {
        await conn.execute(`USE \`tenant_${tenant.slug}\``);
        const files = (await readdir(migrationPath)).filter((f) => f.endsWith('.sql')).sort();
        for (const file of files) {
          const sql = await readFile(join(migrationPath, file), 'utf-8');
          for (const stmt of sql.split(';').filter((s) => s.trim())) {
            await conn.execute(stmt);
          }
        }
      } finally {
        conn.release();
      }
    },

    async migrateAll(): Promise<void> {
      throw new Error('Use listTenants() and call migrateTenant() for each.');
    },

    async seedTenant(tenant: Tenant, seedFn?: (conn: unknown) => Promise<void>): Promise<void> {
      assertValidTenantSlug(tenant.slug); // never interpolate an unsafe slug into SQL
      if (!seedFn) throw new Error('seedFn required');
      const pool = getTenantPool?.(tenant.slug) ?? adminPool;
      const conn = await pool.getConnection();
      try {
        await conn.execute(`USE \`tenant_${tenant.slug}\``);
        await seedFn(conn);
      } finally {
        conn.release();
      }
    },
  };
}

export { createMysqlAdapter, createMysqlDialect, type MysqlAdapterOptions } from './adapter.js';
