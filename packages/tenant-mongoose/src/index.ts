import type { Connection, Schema, Model } from 'mongoose';
import { TenantContextManager } from '@node-tenant/tenant-core';

type ConnectionFactory = (slug: string) => Connection;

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
 * Returns a Mongoose Model scoped to the current tenant's connection.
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
  try {
    return conn.model<T>(name);
  } catch {
    return conn.model<T>(name, schema);
  }
}

/**
 * Create a connection factory backed by a simple in-process cache.
 *
 * Usage:
 *   const getConnection = createConnectionPool('mongodb://localhost:27017');
 *   const User = useTenantModel('User', UserSchema, getConnection);
 */
export function createConnectionPool(baseUri: string, dbPrefix = 'tenant_'): ConnectionFactory {
  const cache = new Map<string, Connection>();

  return (slug: string) => {
    let conn = cache.get(slug);
    if (!conn) {
      const mongoose = require('mongoose') as typeof import('mongoose');
      conn = mongoose.createConnection(`${baseUri}/${dbPrefix}${slug}`);
      cache.set(slug, conn);
    }
    return conn;
  };
}
