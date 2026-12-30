import mongoose from 'mongoose';
import type { Connection, ConnectOptions, Schema, Model } from 'mongoose';
import { TenantContextManager, assertValidTenantSlug, registerTenantDataCleaner } from '@node-tenant/tenant-core';
import { assertMongooseVersion } from './version.js';

export { tenantIdPlugin, getTenantIdPluginModels, type TenantIdPluginOptions } from './tenant-id-plugin.js';

// ─────────────────────────────────────────────────────────────────────────────
// Strategy: 'database' — one MongoDB database per tenant (tenant_<slug>)
// ─────────────────────────────────────────────────────────────────────────────

export type ConnectionFactory = (slug: string) => Connection;

/**
 * Returns the Mongoose connection for the current tenant.
 *
 * Usage:
 *   const connection = useTenantConnection(getConnection);
 *   const User = connection.model('User', UserSchema);
 */
export function useTenantConnection(factory: ConnectionFactory): Connection {
  const ctx = TenantContextManager.currentOrThrow();
  return factory(ctx.slug);
}

/**
 * Returns a Mongoose Model bound to the current tenant's own database.
 *
 * Usage:
 *   const User = useTenantModel('User', UserSchema, getConnection);
 *   const users = await User.find();
 */
export function useTenantModel<T>(
  name: string,
  schema: Schema<T>,
  factory: ConnectionFactory,
): Model<T> {
  const conn = useTenantConnection(factory);
  const existing = conn.models[name] as Model<T> | undefined;
  return existing ?? conn.model<T>(name, schema);
}

/**
 * Create a cached connection factory: one connection per tenant database,
 * named `<dbPrefix><slug>` (default `tenant_<slug>`).
 *
 * The slug is validated (`^[a-z0-9_]+$`, max 50 chars) before it is used in a database name.
 *
 * Usage:
 *   const getConnection = createConnectionPool('mongodb://localhost:27017');
 *   const User = useTenantModel('User', UserSchema, getConnection);
 */
export function createConnectionPool(
  baseUri: string,
  dbPrefix = 'tenant_',
  connectOptions: ConnectOptions = {},
): ConnectionFactory {
  assertMongooseVersion(mongoose.version);
  const cache = new Map<string, Connection>();
  const mainDb = /^mongodb(?:\+srv)?:\/\/[^/]+\/([^?]+)/.exec(baseUri)?.[1];

  // The pool can't drop databases for you: say so instead of reporting a silent "0 deleted".
  registerTenantDataCleaner((tenant) => {
    if (tenant.strategy === 'database' && cache.has(tenant.slug)) {
      console.warn(
        `[tenant-mongoose] deleteData does not drop the pool database "${dbPrefix}${tenant.slug}". ` +
          'Drop it yourself (or use @node-tenant/tenant-mongodb) before the slug is used again.',
      );
    }
  });

  return (slug: string) => {
    assertValidTenantSlug(slug);
    let conn = cache.get(slug);
    if (!conn) {
      const dbName = `${dbPrefix}${slug}`;
      if (dbName.toLowerCase() === mainDb?.toLowerCase() || ['admin', 'local', 'config'].includes(dbName)) {
        throw new Error(`[tenant-mongoose] The database "${dbName}" is not a tenant's. Use another slug or dbPrefix.`);
      }
      const created = mongoose.createConnection(baseUri, { ...connectOptions, dbName });
      // Without this handler an unreachable server ends the Node process. Queries still get their error,
      // and the next call connects again.
      created.asPromise?.().catch((err: unknown) => {
        if (cache.get(slug) === created) cache.delete(slug);
        console.error(`[tenant-mongoose] Could not connect to "${dbName}": ${(err as Error).message}`);
        void created.close().catch(() => undefined);
      });
      cache.set(slug, created);
      conn = created;
    }
    return conn;
  };
}
