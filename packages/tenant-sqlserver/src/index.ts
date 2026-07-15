import type { ConnectionPool } from 'mssql';
import type { DatabaseAdapter, Tenant } from '@node-tenant/tenant-core';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

export interface SQLServerDatabaseAdapterOptions {
  adminPool: ConnectionPool;
  getTenantPool?: (slug: string) => ConnectionPool;
}

/**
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
      return getTenantPool?.(tenant.slug) ?? adminPool;
    },

    async migrateTenant(tenant: Tenant, migrationPath?: string): Promise<void> {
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
      if (!seedFn) throw new Error('seedFn required');
      const pool = getTenantPool?.(tenant.slug) ?? adminPool;
      await seedFn(pool);
    },
  };
}
