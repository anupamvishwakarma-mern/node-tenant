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
  /** `maxConnections`: keep at most this many; the least recently used one is closed. Default: no limit. */
  poolOptions: { maxConnections?: number } = {},
): ConnectionFactory {
  assertMongooseVersion(mongoose.version);
  const cache = new Map<string, Connection>();
  const mainDb = /^mongodb(?:\+srv)?:\/\/[^/]+\/([^?]+)/.exec(baseUri)?.[1];

  const isReserved = (dbName: string) =>
    dbName.toLowerCase() === mainDb?.toLowerCase() || ['admin', 'local', 'config'].includes(dbName);

  // deleteData drops the tenant's database: without it, the next tenant with this slug would read it.
  registerTenantDataCleaner(async (tenant) => {
    if (tenant.strategy !== 'database' || isReserved(`${dbPrefix}${tenant.slug}`)) return;
    const conn = factory(tenant.slug);
    await conn.asPromise();
    await conn.dropDatabase();
  });

  const factory = (slug: string): Connection => {
    assertValidTenantSlug(slug);
    let conn = cache.get(slug);
    if (!conn) {
      const dbName = `${dbPrefix}${slug}`;
      if (isReserved(dbName)) {
        throw new Error(`[tenant-mongoose] The database "${dbName}" is not a tenant's. Use another slug or dbPrefix.`);
      }
      // Idle sockets close after a minute; maxConnections also closes whole connections.
      const created = mongoose.createConnection(baseUri, { maxIdleTimeMS: 60_000, ...connectOptions, dbName });
      (created as unknown as { _nodeTenantPool?: boolean })._nodeTenantPool = true;
      // Without this handler an unreachable server ends the Node process. Queries still get their error,
      // and the next call connects again.
      created.asPromise?.().catch((err: unknown) => {
        if (cache.get(slug) === created) cache.delete(slug);
        console.error(`[tenant-mongoose] Could not connect to "${dbName}": ${(err as Error).message}`);
        void created.close().catch(() => undefined);
      });
      conn = created;
    } else {
      cache.delete(slug); // set again below: the Map's order is the order of last use
    }
    cache.set(slug, conn);
    const max = poolOptions.maxConnections;
    while (max && cache.size > Math.max(1, max)) {
      const [oldSlug, old] = cache.entries().next().value as [string, Connection];
      cache.delete(oldSlug);
      void old.close().catch(() => undefined); // close() lets running operations finish
    }
    return conn;
  };
  return factory;
}
