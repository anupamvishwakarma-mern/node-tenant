import { randomUUID } from 'node:crypto';
import type { Db } from 'mongodb';
import { guardStorage } from '@node-tenant/tenant-core';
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
  { collection: 'tenants', keys: { id: 1 }, unique: true },
];

const isDuplicateKey = (err: unknown): boolean => (err as { code?: number } | null)?.code === 11000;

/**
 * Create a MongoDB-backed StorageAdapter (stores the list of tenants).
 *
 * Usage:
 *   const storage = createMongoStorage(client.db('tenant-control'));
 */
export function createMongoStorage(source: DbSource, options: MongoStorageOptions = {}): MongoStorageAdapter {
  return mongoStorage(source, options, true);
}

/** `cacheDb: false` asks `source` every time: a Mongoose reconnect gives a new database handle. */
function mongoStorage(source: DbSource, options: MongoStorageOptions, cacheDb: boolean): MongoStorageAdapter {
  const autoIndex = options.autoIndex ?? true;

  let dbPromise: Promise<Db> | undefined;
  const getDb = (): Promise<Db> => {
    if (!dbPromise || !cacheDb) {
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

  // Automatic indexes: built before the first operation, and tried again after a failure. Until the unique
  // index exists, reads work but nothing new is created: two tenants could get the same slug.
  let autoIndexPromise: Promise<void> | undefined;
  let indexed = false;
  let warned = false;
  const ready = async (): Promise<Db> => {
    const db = await getDb();
    if (autoIndex) {
      autoIndexPromise ??= buildIndexes(db).then(
        () => {
          indexed = true;
        },
        (err: unknown) => {
          autoIndexPromise = undefined; // try again on the next call
          if (warned) return;
          warned = true;
          process.emitWarning(
            `Could not create indexes (${(err as Error)?.message ?? String(err)}). ` +
              'New tenants, organizations and domains are refused until they exist. Fix the data, then call storage.ensureIndexes().',
            { code: 'NODE_TENANT_INDEX', type: 'TenantStorageWarning' },
          );
        },
      );
      await autoIndexPromise;
    }
    return db;
  };

  /** For writes that rely on a unique index (slug, domain). */
  const unique = async (name: string) => {
    const db = await ready();
    if (autoIndex && !indexed) {
      // The other collections' indexes don't matter here: build the one this write needs, or throw.
      for (const ix of MONGO_STORAGE_INDEXES) {
        if (ix.collection === name && ix.unique && !('id' in ix.keys)) {
          await db.collection(name).createIndex(ix.keys, { unique: true });
        }
      }
    }
    return db.collection(name);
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

  return guardStorage<MongoStorageAdapter>({
    async ensureIndexes() {
      await buildIndexes(await getDb());
      indexed = true;
    },

    async createTenant(data) {
      const doc = { ...data, id: id(), createdAt: new Date(), updatedAt: new Date() };
      const collection = await unique('tenants');
      try {
        await collection.insertOne({ _id: doc.id as any, ...doc });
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
    async claimOrganization(tenantId, organizationId) {
      const r = await (await tenants()).updateOne(
        { id: tenantId, $or: [{ organizationId: null }, { organizationId }] },
        { $set: { organizationId, updatedAt: new Date() } },
      );
      return r.matchedCount > 0;
    },

    async updateTenant(tenantId, data) {
      // Known fields only. undefined changes nothing; null clears organizationId or metadata.
      const $set: Record<string, unknown> = { updatedAt: new Date() };
      const $unset: Record<string, ''> = {};
      for (const [k, v] of Object.entries(data)) {
        if (!['name', 'slug', 'strategy', 'status', 'config', 'metadata', 'organizationId'].includes(k) || v === undefined) continue;
        if (v !== null) $set[k] = v;
        else if (k === 'organizationId' || k === 'metadata') $unset[k] = '';
      }
      try {
        await (await tenants()).updateOne(
          { id: tenantId },
          Object.keys($unset).length ? { $set, $unset } : { $set },
        );
      } catch (err) {
        if (isDuplicateKey(err)) throw new Error(`[tenant-storage-mongodb] Tenant slug "${data.slug}" already exists`);
        throw err;
      }
      const doc = await (await tenants()).findOne({ id: tenantId });
      if (!doc) throw new Error(`[tenant-storage-mongodb] Tenant "${tenantId}" not found`);
      return strip(doc) as unknown as Tenant;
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
      const doc = { ...data, id: id(), createdAt: new Date(), updatedAt: new Date() };
      await (await unique('tenant_organizations')).insertOne({ _id: doc.id as any, ...doc });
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
      const doc = { ...data, id: id(), domain: data.domain.toLowerCase(), createdAt: new Date() };
      const collection = await unique('tenant_domains');
      try {
        await collection.insertOne({ _id: doc.id as any, ...doc });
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
      const doc = { ...data, id: id(), createdAt: new Date() };
      await (await rels()).insertOne({ _id: doc.id as any, ...doc });
      return strip(doc) as unknown as TenantRelationship;
    },
    async getRelationships(tenantId) {
      if (typeof tenantId !== 'string' || !tenantId) return [];
      const docs = await (await rels()).find({
        $or: [{ sourceTenantId: tenantId }, { targetTenantId: tenantId }],
      }).toArray();
      return docs.map((d) => strip(d) as unknown as TenantRelationship);
    },
    async deleteRelationship(relId) {
      await (await rels()).deleteOne({ id: relId });
    },

    async createResourceShare(data) {
      // One share per owner, target and resource: sharing again replaces it, so one unshare removes the access.
      const { resourceType, resourceId, ownerTenantId, targetTenantId } = data;
      const same = { resourceType, resourceId, ownerTenantId, targetTenantId };
      const old = (await (await shares()).find(same).toArray())[0];
      const doc = { ...data, id: (old?.['id'] as string | undefined) ?? id(), createdAt: new Date() };
      if (old) await (await shares()).deleteMany(same);
      await (await shares()).insertOne({ _id: doc.id as any, ...doc });
      return strip(doc) as unknown as ResourceShare;
    },
    async getResourceShares(filter) {
      // An empty or non-text value must never mean "any tenant".
      if (Object.values(filter).some((v) => typeof v !== 'string' || !v)) return [];
      const query: Record<string, unknown> = {};
      if (filter.resourceType) query['resourceType'] = filter.resourceType;
      if (filter.resourceId) query['resourceId'] = filter.resourceId;
      if (filter.ownerTenantId) query['ownerTenantId'] = filter.ownerTenantId;
      if (filter.targetTenantId) query['targetTenantId'] = filter.targetTenantId;
      const docs = await (await shares()).find(query).toArray();
      return docs.map((d) => strip(d) as unknown as ResourceShare);
    },
    async deleteResourceShare(shareId) {
      // Also removes duplicates made before 0.2.4, which would keep the access.
      const share = await (await shares()).findOne({ id: shareId });
      if (!share) return;
      const { resourceType, resourceId, ownerTenantId, targetTenantId } = share;
      await (await shares()).deleteMany({ resourceType, resourceId, ownerTenantId, targetTenantId });
    },

    async createAuditLog(data) {
      const doc = { ...data, id: id(), createdAt: new Date() };
      await (await audit()).insertOne({ _id: doc.id as any, ...doc });
      return strip(doc) as unknown as AuditLog;
    },
    async listAuditLogs(tenantId, limit = 100) {
      if (typeof tenantId !== 'string' || !tenantId) return [];
      const docs = await (await audit())
        .find({ tenantId })
        .sort({ createdAt: -1 })
        .limit(limit)
        .toArray();
      return docs.map((d) => strip(d) as unknown as AuditLog);
    },
  });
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
  return mongoStorage(async () => {
    const conn = connection ?? (await defaultMongooseConnection());
    if (conn.readyState !== 1 || !conn.db) await conn.asPromise();
    if (!conn.db) {
      throw new Error(
        '[tenant-storage-mongodb] Mongoose is not connected. Call mongoose.connect(uri) before the first request.',
      );
    }
    return conn.db as Db;
  }, options, false);
}
