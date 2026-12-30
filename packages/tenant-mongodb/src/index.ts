import type { MongoClient, Db } from 'mongodb';
import { assertValidTenantSlug, type DatabaseAdapter, type Tenant } from '@node-tenant/tenant-core';

export interface MongoDBDatabaseAdapterOptions {
  client: MongoClient;
  dbPrefix?: string;
  /**
   * The database of your tenant list (`createMongoStorage(client.db(…))`). No tenant can use or drop it.
   * Reserved without this: the client's default database, `<dbPrefix>control`, and any database that
   * holds the tenant's own record.
   */
  controlDatabase?: string;
}

/** DatabaseAdapter whose `switchTenant()` is typed to return the tenant's `Db`. */
export interface MongoDBDatabaseAdapter extends DatabaseAdapter {
  switchTenant(tenant: Tenant): Promise<Db>;
}

/**
 * MongoDB DatabaseAdapter — database-per-tenant strategy.
 * Each tenant gets its own MongoDB database named `<prefix><slug>`.
 */
export function createMongoDBDatabaseAdapter(
  options: MongoDBDatabaseAdapterOptions,
): MongoDBDatabaseAdapter {
  const { client, dbPrefix = 'tenant_', controlDatabase } = options;

  function reserved(name: string, why: string): never {
    throw Object.assign(new Error(`[tenant-mongodb] The database "${name}" is not a tenant's: ${why}. Use another slug or dbPrefix.`), {
      code: 'TENANT_NAME_RESERVED',
    });
  }

  /** Databases already checked, so switchTenant() costs one extra query only the first time. */
  const checked = new Set<string>();

  /** The tenant's database, after checking that it isn't the server's, the app's or the tenant list's. */
  async function tenantDb(tenant: Tenant): Promise<Db> {
    // Defense in depth: never build a database name from an unsafe slug.
    const name = `${dbPrefix}${assertValidTenantSlug(tenant.slug)}`;
    if (name.length > 63) reserved(name, 'longer than 63 characters');
    const taken = ['admin', 'local', 'config', `${dbPrefix}control`, controlDatabase, client.options?.dbName];
    // 'test' is the driver's default when the URL names no database: not a choice anyone made.
    if (taken.some((t) => t && t !== 'test' && t.toLowerCase() === name.toLowerCase())) reserved(name, 'its name is reserved');
    const db = client.db(name);
    if (checked.has(`${tenant.id}:${name}`)) return db;
    // Whatever the tenant list's database is called: it holds this tenant's record, a tenant's database never does.
    if (await db.collection('tenants').countDocuments({ id: tenant.id, slug: tenant.slug }, { limit: 1 })) {
      reserved(name, 'it holds the tenant list');
    }
    checked.add(`${tenant.id}:${name}`);
    return db;
  }

  return {
    async createTenantDatabase(tenant: Tenant): Promise<void> {
      // MongoDB creates the database on first write — just ping it
      await (await tenantDb(tenant)).command({ ping: 1 });
    },

    async deleteTenantDatabase(tenant: Tenant): Promise<void> {
      await (await tenantDb(tenant)).dropDatabase();
    },

    async switchTenant(tenant: Tenant): Promise<Db> {
      return tenantDb(tenant);
    },

    async migrateTenant(tenant: Tenant, _migrationPath?: string): Promise<void> {
      // MongoDB migrations are typically handled by a migration tool (e.g. migrate-mongo)
      // This hook is a no-op by default; provide a custom implementation via seedFn
      console.log(`[tenant-mongodb] migrateTenant called for ${tenant.slug} — implement custom logic if needed`);
    },

    async migrateAll(): Promise<void> {
      console.log('[tenant-mongodb] migrateAll — iterate tenants and call migrateTenant()');
    },

    async seedTenant(tenant: Tenant, seedFn?: (db: unknown) => Promise<void>): Promise<void> {
      if (!seedFn) throw new Error('seedFn is required for MongoDB seedTenant');
      await seedFn(await tenantDb(tenant));
    },
  };
}
export { createMongoAdapter, type MongoAdapterOptions } from './adapter.js';
