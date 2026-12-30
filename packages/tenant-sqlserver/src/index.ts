import sql from 'mssql';
import type { ConnectionPool, config as MssqlConfig } from 'mssql';
import { assertValidTenantSlug, type DatabaseAdapter, type Tenant } from '@node-tenant/tenant-core';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createSqlServerDialect } from './adapter.js';

export interface SQLServerDatabaseAdapterOptions {
  adminPool: ConnectionPool;
  /** Your own pool for a tenant. Without it, `database` tenants get a pool made from the config of `adminPool`. */
  getTenantPool?: (slug: string) => ConnectionPool;
}

/**
 * ADVANCED / manual wiring. Most apps should use `createSqlServerAdapter({ connection })`.
 *
 * SQL Server DatabaseAdapter supporting schema and database strategies.
 *
 * - schema strategy: CREATE SCHEMA [<slug>]; migrations run as a user of that schema
 * - database strategy: CREATE DATABASE [tenant_<slug>]. Without `getTenantPool`, the adapter
 *   opens its own pool to that database (never the admin database)
 */
export function createSQLServerDatabaseAdapter(
  options: SQLServerDatabaseAdapterOptions,
): DatabaseAdapter {
  const { adminPool, getTenantPool } = options;
  const configOf = (pool: ConnectionPool) => (pool as unknown as { config: MssqlConfig }).config;
  const tenantPools = new Map<string, Promise<ConnectionPool>>(); // pools opened here, by slug

  const openTenantPool = async (slug: string): Promise<ConnectionPool> => {
    const known = tenantPools.get(slug);
    if (known && (await known).connected) return known;
    if (tenantPools.get(slug) !== known) return openTenantPool(slug); // another call opened a new one meanwhile
    const pool = new sql.ConnectionPool({ ...configOf(adminPool), database: `tenant_${slug}` });
    pool.on('error', () => undefined); // a lost idle connection must not stop the process
    const opening = pool.connect();
    tenantPools.set(slug, opening);
    opening.catch(() => tenantPools.delete(slug));
    return opening;
  };
  const poolFor = async (tenant: Tenant): Promise<ConnectionPool> => {
    const own = getTenantPool?.(tenant.slug);
    if (own) return own;
    return tenant.strategy === 'database' ? openTenantPool(tenant.slug) : adminPool;
  };
  /** Migrations and schema work need their own connections: no time limit, and another database user. */
  const withDialect = async (pool: ConnectionPool, fn: (d: ReturnType<typeof createSqlServerDialect>) => Promise<void>) => {
    const dialect = createSqlServerDialect(configOf(pool));
    try {
      await fn(dialect);
    } finally {
      await dialect.close();
    }
  };

  /** Slugs that are schemas of SQL Server itself: never a tenant's. */
  const assertOwnSchema = (tenant: Tenant) => {
    if (tenant.strategy === 'schema' && /^(dbo|guest|sys|information_schema|db_.*)$/i.test(tenant.slug)) {
      throw new Error(`[tenant-sqlserver] The schema "${tenant.slug}" is not a tenant's. Use another slug.`);
    }
  };

  return {
    async createTenantDatabase(tenant: Tenant): Promise<void> {
      assertValidTenantSlug(tenant.slug); // never interpolate an unsafe slug into SQL
      assertOwnSchema(tenant);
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
      assertOwnSchema(tenant);
      if (tenant.strategy === 'schema') {
        await withDialect(adminPool, (dialect) => dialect.dropSchema!(tenant.slug));
      } else {
        const pool = tenantPools.get(tenant.slug);
        tenantPools.delete(tenant.slug);
        await pool?.then((p) => p.close());
        await adminPool.request().query(`
          IF DB_ID(N'tenant_${tenant.slug}') IS NOT NULL BEGIN
            ALTER DATABASE [tenant_${tenant.slug}] SET SINGLE_USER WITH ROLLBACK IMMEDIATE;
            DROP DATABASE [tenant_${tenant.slug}];
          END
        `);
      }
    },

    async switchTenant(tenant: Tenant): Promise<ConnectionPool> {
      assertValidTenantSlug(tenant.slug); // never interpolate an unsafe slug into SQL
      return poolFor(tenant);
    },

    async migrateTenant(tenant: Tenant, migrationPath?: string): Promise<void> {
      assertValidTenantSlug(tenant.slug); // never interpolate an unsafe slug into SQL
      if (!migrationPath) throw new Error('migrationPath required');
      const files = (await readdir(migrationPath)).filter((f) => f.endsWith('.sql')).sort();
      const scripts = await Promise.all(files.map((file) => readFile(join(migrationPath, file), 'utf-8')));
      await withDialect(await poolFor(tenant), async (dialect) => {
        const schema = tenant.strategy === 'schema';
        if (schema) await dialect.createSchema!(tenant.slug); // also creates the user whose default schema is this one
        for (const script of scripts) await dialect.runMigration(schema ? { kind: 'schema', name: tenant.slug } : { kind: 'main' }, script);
      });
    },

    async migrateAll(): Promise<void> {
      throw new Error('Use listTenants() and call migrateTenant() for each.');
    },

    async seedTenant(tenant: Tenant, seedFn?: (pool: unknown) => Promise<void>): Promise<void> {
      assertValidTenantSlug(tenant.slug); // never interpolate an unsafe slug into SQL
      if (!seedFn) throw new Error('seedFn required');
      await seedFn(await poolFor(tenant));
    },
  };
}

export { createSqlServerAdapter, createSqlServerDialect, parseSqlServerUrl, type SqlServerAdapterOptions } from './adapter.js';
