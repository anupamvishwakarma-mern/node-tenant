import { MongoClient, ObjectId, type Db, type Document, type Filter } from 'mongodb';
import {
  assertCollectionName,
  assertFieldName,
  assertFindOptions,
  assertValidTenantSlug,
  scopeFilter,
  type Tenant,
  type TenantAdapterOptions,
  type TenantCollection,
  type TenantContext,
  type TenantDataFilter,
  type TenantDBAdapter,
  type TenantDocument,
  type TenantFindOptions,
} from '@node-tenant/tenant-core';
import { createMongoStorage, MONGO_STORAGE_INDEXES } from '@node-tenant/tenant-storage-mongodb';

export type MongoAdapterOptions = TenantAdapterOptions;

/** Collections used by the tenant list (never touched by tenant.db() / deleteData). */
const CONTROL_COLLECTIONS = new Set([
  'tenants', 'tenant_organizations', 'tenant_domains', 'tenant_relationships', 'resource_shares', 'audit_logs',
  ...MONGO_STORAGE_INDEXES.map((i) => i.collection),
]);

let warnedMigrations = false;

/** A filter value must be a plain value: `{ $ne: null }` or a RegExp would be a query operator. */
function assertFilterValue(field: string, v: unknown): void {
  if (v === null || v === undefined || ['string', 'number', 'boolean', 'bigint'].includes(typeof v)) return;
  if (v instanceof Date || typeof (v as { _bsontype?: unknown })._bsontype === 'string') return;
  throw new Error(`[tenant-mongodb] The filter value of "${field}" must be a plain value, not an object or a list. Check user input.`);
}

/**
 * MongoDB adapter — one factory for storage, tenant.db(), strategies and migrations.
 *
 * ```js
 * const tenant = createTenant({
 *   strategy: 'tenantId',
 *   resolver: 'subdomain',
 *   adapter: createMongoAdapter({ connection: 'mongodb://localhost:27017/myapp' }),
 * });
 * ```
 * - tenantId strategy: one database (the one in `connection`), every document has `tenantId`.
 * - database strategy: one database per tenant, `<dbPrefix><slug>` (default `tenant_<slug>`).
 * - schema strategy: not supported (MongoDB has no schemas).
 * - migrations: 'external' — use a tool like migrate-mongo.
 */
export function createMongoAdapter(options: MongoAdapterOptions): TenantDBAdapter<Filter<Document>, Db> {
  if (!options?.connection) throw new Error('[tenant-mongodb] createMongoAdapter() needs { connection: "mongodb://…/myapp" }');
  const dbPrefix = options.dbPrefix ?? 'tenant_';
  if (!/^[a-z0-9_]*$/.test(dbPrefix)) throw new Error(`[tenant-mongodb] Unsafe dbPrefix ${JSON.stringify(dbPrefix)}`);

  if (!/^mongodb(\+srv)?:\/\/[^/]+\/[^?]+/.test(options.connection)) {
    console.warn('[tenant-mongodb] The connection string names no database, so the tenant list is saved in "test". Add one: mongodb://…/myapp');
  }
  if (dbPrefix.length > 13) {
    console.warn(`[tenant-mongodb] dbPrefix "${dbPrefix}" is long: with a long slug the database name passes MongoDB's 63 characters.`);
  }

  const client = new MongoClient(options.connection);
  let connecting: Promise<MongoClient> | undefined;
  const connect = () =>
    (connecting ??= client.connect().catch((err: unknown) => {
      connecting = undefined; // try again on the next call, so the app recovers when MongoDB is back
      throw err;
    }));
  const controlDb = async () => (await connect()).db();
  const tenantDb = async (slug: string) => {
    const name = `${dbPrefix}${assertValidTenantSlug(slug)}`;
    if (name.length > 63) {
      throw Object.assign(new Error(`[tenant-mongodb] The database name "${name}" is longer than 63 characters. Use a shorter slug or dbPrefix.`), {
        code: 'TENANT_NAME_RESERVED',
      });
    }
    const c = await connect();
    // A tenant must never use (or drop) the main database, or one of the server's own.
    if (c.db().databaseName.toLowerCase() === name || ['admin', 'local', 'config'].includes(name)) {
      throw Object.assign(
        new Error(`[tenant-mongodb] The database "${name}" is not a tenant's. Use another slug or dbPrefix.`),
        { code: 'TENANT_NAME_RESERVED' },
      );
    }
    return c.db(name);
  };
  /** Tenants this process deleted: a request that is still running must not create the database again. */
  const gone = new Set<string>();
  /** Running tenant.db() calls by tenant id. deprovision() waits for them. */
  const running = new Map<string, Set<Promise<unknown>>>();
  const track = <R>(id: string, work: () => Promise<R>): Promise<R> => {
    const calls = running.get(id) ?? new Set();
    running.set(id, calls);
    const call = work().finally(() => {
      calls.delete(call);
      if (!calls.size) running.delete(id);
    });
    calls.add(call);
    return call;
  };
  const dbFor = (ctx: Pick<TenantContext, 'strategy' | 'slug'>) =>
    ctx.strategy === 'database' ? tenantDb(ctx.slug) : controlDb();

  const indexed = new Set<string>();
  /** Only a write creates the collection (through its index): a mistyped name in find() must not. */
  const coll = async (ctx: TenantContext, name: string, write = false) => {
    if (gone.has(ctx.id)) throw new Error(`[tenant-mongodb] Tenant "${ctx.slug}" was deleted.`);
    const db = await dbFor(ctx);
    const c = db.collection(name);
    const key = `${db.databaseName}.${name}`;
    if (write && !indexed.has(key)) {
      indexed.add(key);
      await c.createIndex({ tenantId: 1 }).catch((err: unknown) => {
        // The index only makes queries faster. 85 / 86: it exists with another name or options. 13: no right to create it.
        if ([13, 85, 86].includes((err as { code?: number }).code ?? 0)) return;
        indexed.delete(key); // try again on the next call
        throw err;
      });
    }
    return c;
  };

  const toFilter = (ctx: TenantContext, filter: TenantDataFilter = {}): Filter<Document> => {
    const f: Record<string, unknown> = {};
    let nothing = false;
    for (const [k, v] of Object.entries(filter)) {
      assertFilterValue(assertFieldName(k), v);
      f[k] = v;
      if (v === undefined) nothing = true;
    }
    // MongoDB reads undefined as null, and null matches every document WITHOUT the field. A missing
    // variable in delete({ email }) would then delete them all. So it matches nothing, as in SQL.
    if (nothing) return { _id: { $in: [] }, tenantId: ctx.id };
    return { ...f, tenantId: ctx.id }; // tenant always last → always wins
  };
  const out = <T extends object>(doc: Document) => {
    const { _id, tenantId, ...rest } = doc;
    void _id; void tenantId;
    return rest as TenantDocument<T>;
  };
  const cleanPatch = (data: Record<string, unknown>) => {
    // Both ids belong to the adapter. A caller's _id could probe another tenant's through duplicate errors.
    const { id: _id, _id: _mongoId, ...rest } = data;
    void _id; void _mongoId;
    for (const k of Object.keys(rest)) assertFieldName(k);
    return rest;
  };

  const adapter: TenantDBAdapter<Filter<Document>, Db> = {
    name: 'mongodb',
    displayName: 'MongoDB',
    packageName: '@node-tenant/tenant-mongodb',
    capabilities: { tenantId: true, schema: false, database: true, migrations: 'external' },
    unsupportedReason: { schema: 'MongoDB has no schemas', migrations: 'use an external migration tool' },
    storage: createMongoStorage(() => controlDb()),

    scope: (query, tenantId) => scopeFilter(query, 'tenantId', tenantId),
    async switchTo(tenant) {
      return dbFor(tenant);
    },
    async provision(tenant) {
      assertValidTenantSlug(tenant.slug);
      if (tenant.strategy === 'database') await (await tenantDb(tenant.slug)).command({ ping: 1 });
      gone.delete(tenant.id);
    },
    async deprovision(tenant) {
      assertValidTenantSlug(tenant.slug);
      if (tenant.strategy !== 'database') return;
      const db = await tenantDb(tenant.slug);
      gone.add(tenant.id); // no new calls
      await Promise.allSettled([...(running.get(tenant.id) ?? [])]);
      await db.dropDatabase();
      for (const key of [...indexed]) if (key.startsWith(`${db.databaseName}.`)) indexed.delete(key);
    },

    collection<T extends object>(name: string, getContext: () => TenantContext): TenantCollection<T> {
      assertCollectionName(name);
      if (CONTROL_COLLECTIONS.has(name)) throw new Error(`[tenant-mongodb] "${name}" is reserved for the tenant list.`);
      return {
        async insert(doc) {
          const ctx = getContext();
          return track(ctx.id, async () => {
            const data = cleanPatch(doc as Record<string, unknown>);
            const _id = new ObjectId();
            const stored = { _id, id: _id.toHexString(), ...data, tenantId: ctx.id };
            await (await coll(ctx, name, true)).insertOne(stored);
            return out<T>(stored);
          });
        },
        async find(filter, opts: TenantFindOptions = {}) {
          const ctx = getContext();
          return track(ctx.id, async () => {
            const q = toFilter(ctx, filter);
            const unknown = Object.keys(opts).filter((k) => k !== 'limit' && k !== 'sort');
            if (unknown.length) throw new Error(`[tenant-mongodb] find() has no option "${unknown[0]}". It takes limit and sort.`);
            assertFindOptions(opts);
            const sorts = Object.entries(opts.sort ?? {});
            if (sorts.length > 1) throw new Error('[tenant-mongodb] find() sorts by one field. For more, use a native query.');
            if (opts.limit !== undefined && opts.limit <= 0) return []; // MongoDB reads limit 0 as "no limit"
            const sortEntry = sorts[0];
            const sort: Record<string, 1 | -1> = sortEntry ? { [assertFieldName(sortEntry[0])]: sortEntry[1], _id: 1 } : { _id: 1 };
            let cursor = (await coll(ctx, name)).find(q).sort(sort);
            if (opts.limit !== undefined) cursor = cursor.limit(opts.limit);
            return (await cursor.toArray()).map((d) => out<T>(d));
          });
        },
        async findOne(filter) {
          const ctx = getContext();
          return track(ctx.id, async () => {
            const doc = await (await coll(ctx, name)).findOne(toFilter(ctx, filter), { sort: { _id: 1 } });
            return doc ? out<T>(doc) : null;
          });
        },
        async update(filter, patch) {
          const ctx = getContext();
          return track(ctx.id, async () => {
            const p = cleanPatch(patch as Record<string, unknown>);
            const res = await (await coll(ctx, name)).updateMany(toFilter(ctx, filter), { $set: p });
            return res.matchedCount;
          });
        },
        async delete(filter) {
          if (!filter || typeof filter !== 'object') throw new Error('[tenant-mongodb] delete() needs a filter. Use delete({}) to delete all.');
          const ctx = getContext();
          return track(ctx.id, async () => {
            return (await (await coll(ctx, name)).deleteMany(toFilter(ctx, filter))).deletedCount;
          });
        },
        async count(filter) {
          const ctx = getContext();
          return track(ctx.id, async () => {
            return (await coll(ctx, name)).countDocuments(toFilter(ctx, filter));
          });
        },
      };
    },

    async deleteTenantData(tenant) {
      if (tenant.strategy !== 'tenantId') return 0; // database strategy: deprovision drops the database
      const db = await controlDb();
      let total = 0;
      for (const { name } of await db.listCollections({}, { nameOnly: true }).toArray()) {
        if (CONTROL_COLLECTIONS.has(name) || name.startsWith('system.')) continue;
        total += (await db.collection(name).deleteMany({ tenantId: tenant.id })).deletedCount;
      }
      return total;
    },

    async migrate() {
      if (!warnedMigrations) {
        warnedMigrations = true;
        console.warn('[tenant-mongodb] MongoDB has no SQL migrations — use an external migration tool (e.g. migrate-mongo).');
      }
    },
    async migrateAll() {
      await adapter.migrate(undefined as unknown as Tenant);
    },

    async close() {
      await client.close();
    },
  };
  return adapter;
}
