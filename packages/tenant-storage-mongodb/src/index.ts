import { randomUUID } from 'node:crypto';
import type { Db } from 'mongodb';
import type {
  StorageAdapter,
  Tenant,
  Organization,
  TenantDomain,
  TenantRelationship,
  ResourceShare,
  AuditLog,
} from '@node-tenant/tenant-core';

/** A `Db`, or a function that returns one (sync or async) — called on first use. */
export type DbSource = Db | (() => Db | Promise<Db>);

export interface MongoStorageOptions {
  /**
   * Create the indexes the adapter needs on first use (default `true`).
   * The unique indexes stop two servers from creating the same tenant slug
   * or claiming the same domain at the same moment.
   */
  autoIndex?: boolean;
}

/** StorageAdapter plus MongoDB-specific helpers. */
export interface MongoStorageAdapter extends StorageAdapter {
  /** Create all indexes now (idempotent). Throws if one can't be built, e.g. duplicate slugs already exist. */
  ensureIndexes(): Promise<void>;
}

/** Indexes created by `ensureIndexes()`. */
export const MONGO_STORAGE_INDEXES: ReadonlyArray<{
  collection: string;
  keys: Record<string, 1 | -1>;
  unique?: boolean;
}> = [
  { collection: 'tenants', keys: { slug: 1 }, unique: true },
  { collection: 'tenant_organizations', keys: { slug: 1 }, unique: true },
  { collection: 'tenant_domains', keys: { domain: 1 }, unique: true },
  { collection: 'resource_shares', keys: { resourceType: 1, resourceId: 1, targetTenantId: 1 } },
  { collection: 'audit_logs', keys: { tenantId: 1, createdAt: -1 } },
];

const isDuplicateKey = (err: unknown): boolean => (err as { code?: number } | null)?.code === 11000;

/**
 * Create a MongoDB-backed StorageAdapter (stores the list of tenants).
 *
 * Usage:
 *   const storage = createMongoStorage(client.db('tenant_control'));
 */
export function createMongoStorage(source: DbSource, options: MongoStorageOptions = {}): MongoStorageAdapter {
  const autoIndex = options.autoIndex ?? true;

  let dbPromise: Promise<Db> | undefined;
  const getDb = (): Promise<Db> => {
    if (!dbPromise) {
      dbPromise = Promise.resolve(typeof source === 'function' ? source() : source);
      dbPromise.catch(() => {
        dbPromise = undefined; // retry on the next call
      });
    }
    return dbPromise;
  };

  const buildIndexes = async (db: Db): Promise<void> => {
    await Promise.all(
      MONGO_STORAGE_INDEXES.map((ix) =>
        db.collection(ix.collection).createIndex(ix.keys, ix.unique ? { unique: true } : {}),
      ),
    );
  };

  // Automatic indexes: built once, before the first operation. If they can't be
  // built (e.g. duplicate slugs already stored) the app keeps working and Node
  // prints a warning — call ensureIndexes() to get the real error.
  let autoIndexPromise: Promise<void> | undefined;
  const ready = async (): Promise<Db> => {
    const db = await getDb();
    if (autoIndex) {
      autoIndexPromise ??= buildIndexes(db).catch((err: unknown) => {
        process.emitWarning(
          `Could not create indexes (${(err as Error)?.message ?? String(err)}). ` +
            'Duplicate tenant and organization slugs are NOT prevented. Fix the data, then call storage.ensureIndexes().',
          { code: 'NODE_TENANT_INDEX', type: 'TenantStorageWarning' },
        );
      });
      await autoIndexPromise;
    }
    return db;
  };

  const col = async (name: string) => (await ready()).collection(name);
  const tenants = () => col('tenants');
  const orgs = () => col('tenant_organizations');
  const domains = () => col('tenant_domains');
  const rels = () => col('tenant_relationships');
  const shares = () => col('resource_shares');
  const audit = () => col('audit_logs');

  function id() {
    return randomUUID();
  }

  function strip(doc: unknown): Record<string, unknown> {
    const { _id, ...rest } = doc as Record<string, unknown>;
    void _id;
    return rest;
  }

  return {
    async ensureIndexes() {
      await buildIndexes(await getDb());
    },

    async createTenant(data) {
      const doc = { id: id(), ...data, createdAt: new Date(), updatedAt: new Date() };
      try {
        await (await tenants()).insertOne({ _id: doc.id as any, ...doc });
      } catch (err) {
        if (isDuplicateKey(err)) throw new Error(`[tenant-storage-mongodb] Tenant slug "${data.slug}" already exists`);
        throw err;
      }
      return strip(doc) as unknown as Tenant;
    },
    async getTenant(id) {
      const doc = await (await tenants()).findOne({ id });
      return doc ? strip(doc) as unknown as Tenant : null;
    },
    async getTenantBySlug(slug) {
      const doc = await (await tenants()).findOne({ slug });
      return doc ? strip(doc) as unknown as Tenant : null;
    },
    async updateTenant(tenantId, data) {
      // null / undefined CLEAR a field (e.g. detachTenant sets organizationId: null).
      const $set: Record<string, unknown> = { updatedAt: new Date() };
      const $unset: Record<string, ''> = {};
      for (const [k, v] of Object.entries(data)) {
        if (k === 'id' || k === '_id') continue;
        if (v === null || v === undefined) $unset[k] = '';
        else $set[k] = v;
      }
      await (await tenants()).updateOne(
        { id: tenantId },
        Object.keys($unset).length ? { $set, $unset } : { $set },
      );
      const doc = await (await tenants()).findOne({ id: tenantId });
      return strip(doc!) as unknown as Tenant;
    },
    async deleteTenant(tenantId) {
      // Everything that points to the tenant goes first. The audit log stays.
      await (await domains()).deleteMany({ tenantId });
      await (await shares()).deleteMany({ $or: [{ ownerTenantId: tenantId }, { targetTenantId: tenantId }] });
      await (await rels()).deleteMany({ $or: [{ sourceTenantId: tenantId }, { targetTenantId: tenantId }] });
      await (await tenants()).deleteOne({ id: tenantId });
    },
    async listTenants(filter) {
      const docs = await (await tenants()).find(filter as any ?? {}).toArray();
      return docs.map((d) => strip(d) as unknown as Tenant);
    },

    async createOrganization(data) {
      const doc = { id: id(), ...data, createdAt: new Date(), updatedAt: new Date() };
      await (await orgs()).insertOne({ _id: doc.id as any, ...doc });
      return strip(doc) as unknown as Organization;
    },
    async getOrganization(orgId) {
      const doc = await (await orgs()).findOne({ id: orgId });
      return doc ? strip(doc) as unknown as Organization : null;
    },
    async updateOrganization(orgId, data) {
      await (await orgs()).updateOne({ id: orgId }, { $set: data });
      const doc = await (await orgs()).findOne({ id: orgId });
      return strip(doc!) as unknown as Organization;
    },
    async deleteOrganization(orgId) {
      await (await orgs()).deleteOne({ id: orgId });
    },
    async listOrganizations() {
      const docs = await (await orgs()).find({}).toArray();
      return docs.map((d) => strip(d) as unknown as Organization);
    },

    async createDomain(data) {
      const doc = { id: id(), ...data, domain: data.domain.toLowerCase(), createdAt: new Date() };
      try {
        await (await domains()).insertOne({ _id: doc.id as any, ...doc });
      } catch (err) {
        if (isDuplicateKey(err)) throw new Error(`[tenant-storage-mongodb] Domain "${data.domain}" already exists`);
        throw err;
      }
      return strip(doc) as unknown as TenantDomain;
    },
    async getDomainByHost(host) {
      const doc = await (await domains()).findOne({ domain: host.toLowerCase() });
      return doc ? strip(doc) as unknown as TenantDomain : null;
    },
    async deleteDomain(domainId) {
      await (await domains()).deleteOne({ id: domainId });
    },

    async createRelationship(data) {
      const doc = { id: id(), ...data, createdAt: new Date() };
      await (await rels()).insertOne({ _id: doc.id as any, ...doc });
      return strip(doc) as unknown as TenantRelationship;
    },
    async getRelationships(tenantId) {
      const docs = await (await rels()).find({
        $or: [{ sourceTenantId: tenantId }, { targetTenantId: tenantId }],
      }).toArray();
      return docs.map((d) => strip(d) as unknown as TenantRelationship);
    },
    async deleteRelationship(relId) {
      await (await rels()).deleteOne({ id: relId });
    },

    async createResourceShare(data) {
      const doc = { id: id(), ...data, createdAt: new Date() };
      await (await shares()).insertOne({ _id: doc.id as any, ...doc });
      return strip(doc) as unknown as ResourceShare;
    },
    async getResourceShares(filter) {
      const query: Record<string, unknown> = {};
      if (filter.resourceType) query['resourceType'] = filter.resourceType;
      if (filter.resourceId) query['resourceId'] = filter.resourceId;
      if (filter.ownerTenantId) query['ownerTenantId'] = filter.ownerTenantId;
      if (filter.targetTenantId) query['targetTenantId'] = filter.targetTenantId;
      const docs = await (await shares()).find(query).toArray();
      return docs.map((d) => strip(d) as unknown as ResourceShare);
    },
    async deleteResourceShare(shareId) {
      await (await shares()).deleteOne({ id: shareId });
    },

    async createAuditLog(data) {
      const doc = { id: id(), ...data, createdAt: new Date() };
      await (await audit()).insertOne({ _id: doc.id as any, ...doc });
      return strip(doc) as unknown as AuditLog;
    },
    async listAuditLogs(tenantId, limit = 100) {
      const docs = await (await audit())
        .find({ tenantId })
        .sort({ createdAt: -1 })
        .limit(limit)
        .toArray();
      return docs.map((d) => strip(d) as unknown as AuditLog);
    },
  };
}

// ─── Mongoose ─────────────────────────────────────────────────────────────────

/** The parts of a Mongoose `Connection` that `mongooseStorage()` uses. */
export interface MongooseConnectionLike {
  readyState: number;
  db?: unknown;
  asPromise(): Promise<unknown>;
}

async function defaultMongooseConnection(): Promise<MongooseConnectionLike> {
  const name = 'mongoose'; // optional peer dependency, loaded only when needed
  try {
    const mod = (await import(name)) as { default?: { connection: MongooseConnectionLike }; connection?: MongooseConnectionLike };
    const connection = mod.default?.connection ?? mod.connection;
    if (!connection) throw new Error('no connection export');
    return connection;
  } catch {
    throw new Error(
      '[tenant-storage-mongodb] mongooseStorage() needs mongoose. Install it: npm install mongoose',
    );
  }
}

/**
 * Store tenant records using your Mongoose connection (no extra setup).
 *
 * With no argument it uses Mongoose's default connection — the one opened by
 * `mongoose.connect(...)`. The database is looked up on first use, so you can
 * call this before `mongoose.connect()` finishes.
 *
 * Usage:
 *   const tenant = createTenant({ strategy: 'tenantId', resolver: 'subdomain', storage: mongooseStorage() });
 */
export function mongooseStorage(
  connection?: MongooseConnectionLike,
  options: MongoStorageOptions = {},
): MongoStorageAdapter {
  return createMongoStorage(async () => {
    const conn = connection ?? (await defaultMongooseConnection());
    if (conn.readyState !== 1 || !conn.db) await conn.asPromise();
    if (!conn.db) {
      throw new Error(
        '[tenant-storage-mongodb] Mongoose is not connected. Call mongoose.connect(uri) before the first request.',
      );
    }
    return conn.db as Db;
  }, options);
}
