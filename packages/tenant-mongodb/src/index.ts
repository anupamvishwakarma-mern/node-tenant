import type { MongoClient, Db } from 'mongodb';
import { assertValidTenantSlug, type DatabaseAdapter, type Tenant } from '@node-tenant/tenant-core';

export interface MongoDBDatabaseAdapterOptions {
  client: MongoClient;
  dbPrefix?: string;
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
  const { client, dbPrefix = 'tenant_' } = options;

  function dbName(tenant: Tenant): string {
    // Defense in depth: never build a database name from an unsafe slug.
    return `${dbPrefix}${assertValidTenantSlug(tenant.slug)}`;
  }

  return {
    async createTenantDatabase(tenant: Tenant): Promise<void> {
      // MongoDB creates the database on first write — just ping it
      await client.db(dbName(tenant)).command({ ping: 1 });
    },

    async deleteTenantDatabase(tenant: Tenant): Promise<void> {
      await client.db(dbName(tenant)).dropDatabase();
    },

    async switchTenant(tenant: Tenant): Promise<Db> {
      return client.db(dbName(tenant));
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
      const db = client.db(dbName(tenant));
      await seedFn(db);
    },
  };
}
export { createMongoAdapter, type MongoAdapterOptions } from './adapter.js';
