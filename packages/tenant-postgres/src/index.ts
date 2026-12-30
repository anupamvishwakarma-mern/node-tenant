import type { Pool, PoolClient } from 'pg';
import { assertValidTenantSlug, type DatabaseAdapter, type Tenant } from '@node-tenant/tenant-core';
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';

export interface PostgresDatabaseAdapterOptions {
  /** Pool connected to the control / admin database */
  adminPool: Pool;
  /** Factory to get a pool for a tenant slug (for 'database' strategy) */
  getTenantPool?: (slug: string) => Pool;
  /** Template database to clone when creating a new tenant database. Default: 'template1' */
  template?: string;
}

/**
 * ADVANCED / manual wiring. Most apps should use `createPostgresAdapter({ connection })`.
 *
 * PostgreSQL DatabaseAdapter supporting schema and database strategies.
 *
 * - schema strategy: CREATE SCHEMA IF NOT EXISTS "<slug>"; SET search_path = "<slug>"
 * - database strategy: CREATE DATABASE "tenant_<slug>" TEMPLATE template1
 */
export function createPostgresDatabaseAdapter(
  options: PostgresDatabaseAdapterOptions,
): DatabaseAdapter {
  const { adminPool, getTenantPool, template = 'template1' } = options;

  /** A schema tenant named `public` or `pg_…` would be, and on delete would drop, a shared schema. */
  const assertTenantSlug = (tenant: Tenant) => {
    assertValidTenantSlug(tenant.slug);
    if (tenant.strategy === 'schema' && (tenant.slug === 'public' || tenant.slug === 'information_schema' || tenant.slug.startsWith('pg_'))) {
      throw Object.assign(new Error(`[tenant-postgres] "${tenant.slug}" is a PostgreSQL schema, not a tenant's.`), { code: 'TENANT_NAME_RESERVED' });
    }
  };

  /** One connection for the tenant. The slug must be validated first. */
  async function tenantConnection(tenant: Tenant): Promise<PoolClient> {
    const tenantPool = getTenantPool?.(tenant.slug);
    if (tenant.strategy === 'database' && !tenantPool) {
      throw new Error('[tenant-postgres] The "database" strategy needs getTenantPool, or this would run on the main database.');
    }
    const client = await (tenantPool ?? adminPool).connect();
    if (tenant.strategy === 'schema') {
      // search_path stays on a released connection. The next user of the shared pool would then read
      // this tenant's tables, so close the connection instead of reusing it.
      const release = client.release.bind(client);
      client.release = () => release(true);
      try {
        await client.query(`SET search_path TO "${tenant.slug}"`);
      } catch (err) {
        client.release();
        throw err;
      }
    }
    return client;
  }

  return {
    async createTenantDatabase(tenant: Tenant): Promise<void> {
      assertTenantSlug(tenant); // never interpolate an unsafe slug into SQL
      if (tenant.strategy === 'schema') {
        await adminPool.query(`CREATE SCHEMA IF NOT EXISTS "${tenant.slug}"`);
      } else if (tenant.strategy === 'database') {
        // Must run outside a transaction
        const client = await adminPool.connect();
        try {
          // Look first, so a failed attempt can be repeated.
          const exists = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [`tenant_${tenant.slug}`]);
          if (!exists.rowCount) await client.query(`CREATE DATABASE "tenant_${tenant.slug}" TEMPLATE ${template}`);
        } finally {
          client.release();
        }
      }
    },

    async deleteTenantDatabase(tenant: Tenant): Promise<void> {
      assertTenantSlug(tenant); // never interpolate an unsafe slug into SQL
      if (tenant.strategy === 'schema') {
        await adminPool.query(`DROP SCHEMA IF EXISTS "${tenant.slug}" CASCADE`);
      } else if (tenant.strategy === 'database') {
        const client = await adminPool.connect();
        try {
          // Terminate connections first
          await client.query(
            `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1`,
            [`tenant_${tenant.slug}`],
          );
          await client.query(`DROP DATABASE IF EXISTS "tenant_${tenant.slug}"`);
        } finally {
          client.release();
        }
      }
    },

    async switchTenant(tenant: Tenant): Promise<PoolClient> {
      assertTenantSlug(tenant); // never interpolate an unsafe slug into SQL
      return tenantConnection(tenant);
    },

    async migrateTenant(tenant: Tenant, migrationPath?: string): Promise<void> {
      assertTenantSlug(tenant); // never interpolate an unsafe slug into SQL
      if (!migrationPath) throw new Error('migrationPath is required for PostgreSQL migrations');

      const client = await tenantConnection(tenant);

      try {
        const files = (await readdir(migrationPath))
          .filter((f) => f.endsWith('.sql'))
          .sort();

        for (const file of files) {
          const { readFile } = await import('node:fs/promises');
          const sql = await readFile(join(migrationPath, file), 'utf-8');
          await client.query(sql);
        }
      } finally {
        client.release();
      }
    },

    async migrateAll(migrationPath?: string): Promise<void> {
      throw new Error(
        'migrateAll requires access to all tenants. Use your StorageAdapter to list tenants and call migrateTenant() for each.',
      );
    },

    async seedTenant(tenant: Tenant, seedFn?: (connection: unknown) => Promise<void>): Promise<void> {
      assertTenantSlug(tenant); // never interpolate an unsafe slug into SQL
      if (!seedFn) throw new Error('seedFn is required');
      const client = await tenantConnection(tenant);
      try {
        await seedFn(client);
      } finally {
        client.release();
      }
    },
  };
}

export { createPostgresAdapter, createPostgresDialect, type PostgresAdapterOptions } from './adapter.js';
