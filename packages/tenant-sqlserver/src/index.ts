import type { ConnectionPool } from 'mssql';
import { assertValidTenantSlug, type DatabaseAdapter, type Tenant } from '@node-tenant/tenant-core';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

export interface SQLServerDatabaseAdapterOptions {
  adminPool: ConnectionPool;
  getTenantPool?: (slug: string) => ConnectionPool;
}

/**
 * ADVANCED / manual wiring. Most apps should use `createSqlServerAdapter({ connection })`.
 *
 * SQL Server DatabaseAdapter supporting schema and database strategies.
 *
 * - schema strategy: CREATE SCHEMA [<slug>]; USE <schema> via SET SCHEMA
 * - database strategy: CREATE DATABASE [tenant_<slug>]
 */
export function createSQLServerDatabaseAdapter(
  options: SQLServerDatabaseAdapterOptions,
): DatabaseAdapter {
  const { adminPool, getTenantPool } = options;

  return {
    async createTenantDatabase(tenant: Tenant): Promise<void> {
      assertValidTenantSlug(tenant.slug); // never interpolate an unsafe slug into SQL
      if (tenant.strategy === 'schema') {
        await adminPool.request().query(`
          IF NOT EXISTS (SELECT * FROM sys.schemas WHERE name = '${tenant.slug}')
          EXEC('CREATE SCHEMA [${tenant.slug}]')
        `);
      } else {
        await adminPool.request().query(`
          IF NOT EXISTS (SELECT name FROM sys.databases WHERE name = 'tenant_${tenant.slug}')
          CREATE DATABASE [tenant_${tenant.slug}]
        `);
      }
    },

    async deleteTenantDatabase(tenant: Tenant): Promise<void> {
      assertValidTenantSlug(tenant.slug); // never interpolate an unsafe slug into SQL
      if (tenant.strategy === 'schema') {
        await adminPool.request().query(`DROP SCHEMA IF EXISTS [${tenant.slug}]`);
      } else {
        await adminPool.request().query(`
          ALTER DATABASE [tenant_${tenant.slug}] SET SINGLE_USER WITH ROLLBACK IMMEDIATE;
          DROP DATABASE [tenant_${tenant.slug}]
        `);
      }
    },

    async switchTenant(tenant: Tenant): Promise<ConnectionPool> {
      assertValidTenantSlug(tenant.slug); // never interpolate an unsafe slug into SQL
      return getTenantPool?.(tenant.slug) ?? adminPool;
    },

    async migrateTenant(tenant: Tenant, migrationPath?: string): Promise<void> {
      assertValidTenantSlug(tenant.slug); // never interpolate an unsafe slug into SQL
      if (!migrationPath) throw new Error('migrationPath required');
      const pool = getTenantPool?.(tenant.slug) ?? adminPool;
      const files = (await readdir(migrationPath)).filter((f) => f.endsWith('.sql')).sort();
      for (const file of files) {
        const sql = await readFile(join(migrationPath, file), 'utf-8');
        if (tenant.strategy === 'schema') {
          await pool.request().query(`USE [${tenant.slug}]; ${sql}`);
        } else {
          await pool.request().query(sql);
        }
      }
    },

    async migrateAll(): Promise<void> {
      throw new Error('Use listTenants() and call migrateTenant() for each.');
    },

    async seedTenant(tenant: Tenant, seedFn?: (pool: unknown) => Promise<void>): Promise<void> {
      assertValidTenantSlug(tenant.slug); // never interpolate an unsafe slug into SQL
      if (!seedFn) throw new Error('seedFn required');
      const pool = getTenantPool?.(tenant.slug) ?? adminPool;
      await seedFn(pool);
    },
  };
}

export { createSqlServerAdapter, createSqlServerDialect, parseSqlServerUrl, type SqlServerAdapterOptions } from './adapter.js';
