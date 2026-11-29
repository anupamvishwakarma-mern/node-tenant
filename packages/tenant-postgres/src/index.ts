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

  return {
    async createTenantDatabase(tenant: Tenant): Promise<void> {
      assertValidTenantSlug(tenant.slug); // never interpolate an unsafe slug into SQL
      if (tenant.strategy === 'schema') {
        await adminPool.query(`CREATE SCHEMA IF NOT EXISTS "${tenant.slug}"`);
      } else if (tenant.strategy === 'database') {
        // Must run outside a transaction
        const client = await adminPool.connect();
        try {
          await client.query(`CREATE DATABASE "tenant_${tenant.slug}" TEMPLATE ${template}`);
        } finally {
          client.release();
        }
      }
    },

    async deleteTenantDatabase(tenant: Tenant): Promise<void> {
      assertValidTenantSlug(tenant.slug); // never interpolate an unsafe slug into SQL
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
      assertValidTenantSlug(tenant.slug); // never interpolate an unsafe slug into SQL
      const pool = getTenantPool?.(tenant.slug) ?? adminPool;
      const client = await pool.connect();

      if (tenant.strategy === 'schema') {
        await client.query(`SET search_path TO "${tenant.slug}"`);
      }

      return client;
    },

    async migrateTenant(tenant: Tenant, migrationPath?: string): Promise<void> {
      assertValidTenantSlug(tenant.slug); // never interpolate an unsafe slug into SQL
      if (!migrationPath) throw new Error('migrationPath is required for PostgreSQL migrations');

      const pool = getTenantPool?.(tenant.slug) ?? adminPool;
      const client = await pool.connect();

      try {
        if (tenant.strategy === 'schema') {
          await client.query(`SET search_path TO "${tenant.slug}"`);
        }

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
      assertValidTenantSlug(tenant.slug); // never interpolate an unsafe slug into SQL
      if (!seedFn) throw new Error('seedFn is required');
      const pool = getTenantPool?.(tenant.slug) ?? adminPool;
      const client = await pool.connect();
      try {
        if (tenant.strategy === 'schema') {
          await client.query(`SET search_path TO "${tenant.slug}"`);
        }
        await seedFn(client);
      } finally {
        client.release();
      }
    },
  };
}

export { createPostgresAdapter, createPostgresDialect, type PostgresAdapterOptions } from './adapter.js';
