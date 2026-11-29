import mongoose from 'mongoose';
import type { Connection, ConnectOptions, Schema, Model } from 'mongoose';
import { TenantContextManager, assertValidTenantSlug } from '@node-tenant/tenant-core';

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
  const cache = new Map<string, Connection>();

  return (slug: string) => {
    assertValidTenantSlug(slug);
    let conn = cache.get(slug);
    if (!conn) {
      conn = mongoose.createConnection(baseUri, { ...connectOptions, dbName: `${dbPrefix}${slug}` });
      cache.set(slug, conn);
    }
    return conn;
  };
}
