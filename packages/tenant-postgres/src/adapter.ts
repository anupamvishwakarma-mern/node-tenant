import pg from 'pg';
import type { Pool, PoolClient } from 'pg';
export type { Pool as PostgresPool };
import type { TenantAdapterOptions, TenantDBAdapter } from '@node-tenant/tenant-core';
import { createSqlAdapter, prefixControlTables, type SqlTableOptions, assertSafeSqlName, type SqlDialect, type SqlOwner, type SqlTarget } from '@node-tenant/tenant-core/sql';


const DDL_LOCK = 'node_tenant_ddl';

export interface PostgresAdapterOptions extends TenantAdapterOptions, SqlTableOptions {
  /** pg pool settings, for the main pool and every tenant pool (each has its own `max`). */
  pool?: Pick<pg.PoolConfig, 'max' | 'connectionTimeoutMillis' | 'idleTimeoutMillis' | 'ssl' | 'statement_timeout'>;
  /** schema strategy: a schema for extensions (e.g. citext), added to each tenant's search_path. Not `public`. */
  extensionsSchema?: string;
  /** Use a schema / database that already exists and was not made by this adapter. Default: refuse it. */
  adoptExisting?: boolean;
}

/**
 * Take `options=` out of the connection string. pg lets the string win over the `options` setting, so
 * `?options=…` would silently replace the tenant's search_path and every tenant would share `public`.
 */
export function splitOptions(connection: string): { connectionString: string; options: string } {
  const found: string[] = [];
  const connectionString = connection
    .replace(/([?&])options=([^&]*)(&|$)/gi, (_m, start: string, value: string, end: string) => {
      found.push(decodeURIComponent(value.replace(/\+/g, ' ')));
      return end ? start : '';
    });
  return { connectionString, options: found.join(' ') };
}

/**
 * A client that refuses to work unless the server really put it in the tenant's schema. A pooler that
 * ignores startup options (PgBouncer `ignore_startup_parameters = options`) or an old `pg` would
 * otherwise leave it in `public` without any error.
 */
function schemaClient(schema: string): typeof pg.Client {
  // pg's connect() has two overloads (callback and promise); one method serves both.
  const Base = pg.Client as unknown as new (config?: pg.ClientConfig) => Omit<pg.Client, 'connect'> & { connect(cb: (err: Error) => void): void };
  return class extends Base {
    override connect(callback?: (err: Error) => void): any {
      const run = (done: (err: Error) => void) =>
        super.connect((err: Error) => {
          if (err) return done(err);
          this.query('SELECT current_schema() AS schema', (queryErr, result) => {
            if (!queryErr && result.rows[0]?.schema === schema) return done(null as unknown as Error);
            const error = queryErr ?? new Error(
              `[tenant-postgres] The connection is not in schema "${schema}" (it is in "${result?.rows[0]?.schema}"). ` +
                'Refusing it, or tenants would share data. A connection pooler must pass the `options` startup parameter.',
            );
            void this.end().catch(() => undefined);
            done(error);
          });
        });
      if (callback) return run(callback);
      return new Promise<void>((resolve, reject) => run((err) => (err ? reject(err) : resolve())));
    }
  } as unknown as typeof pg.Client;
}

/** Each pool's connected clients, so endPool() can wait until their sockets have really closed. */
const liveClients = new WeakMap<Pool, Set<PoolClient>>();

function newPool(config: pg.PoolConfig): Pool {
  const pool = new pg.Pool(config);
  const clients = new Set<PoolClient>();
  liveClients.set(pool, clients);
  // The server may close a connection at any time (restart, failover, idle timeout). pg reports that as
  // an 'error' event, and Node stops the process when nobody listens. The pool replaces the connection by
  // itself, and a query that was running still rejects, so there is nothing else to do here.
  pool.on('error', () => undefined);
  pool.on('connect', (c) => {
    c.on('error', () => undefined); // the same, while the connection is in use (e.g. inside a transaction)
    clients.add(c);
    c.once('end', () => clients.delete(c));
  });
  return pool;
}

/**
 * End a pool and wait until every one of its connections has closed.
 *
 * pg-pool's own `end()` resolves as soon as idle clients leave its list, before their sockets close,
 * so a `DROP DATABASE … WITH (FORCE)` issued right after would terminate those still-open backends.
 * So: wait for every client's `end`.
 */
async function endPool(pool: Pool): Promise<void> {
  const closed = [...(liveClients.get(pool) ?? [])].map((c) => new Promise<void>((resolve) => c.once('end', () => resolve())));
  await pool.end();
  await Promise.all(closed);
}

/** Build the PostgreSQL dialect for the shared SQL engine. */
export function createPostgresDialect(
  connection: string,
  settings: Pick<PostgresAdapterOptions, 'pool' | 'extensionsSchema' | 'adoptExisting'> = {},
): SqlDialect<Pool> {
  // Without a limit a server that accepts but never answers leaves requests waiting forever.
  settings = { ...settings, pool: { connectionTimeoutMillis: 30_000, ...settings.pool } };
  const extensions = settings.extensionsSchema && assertSafeSqlName(settings.extensionsSchema);
  if (extensions === 'public') throw new Error('[tenant-postgres] extensionsSchema can\'t be "public": tenants would see its tables.');
  const main = newPool({ ...settings.pool, connectionString: connection });
  const tenantPools = new Map<string, Pool>();
  const schemaPools = new Map<string, Pool>();

  /** A pool whose every connection is pinned to one schema by the server (`-c search_path=…`). */
  const schemaPool = (name: string): Pool => {
    let p = schemaPools.get(name);
    if (!p) {
      const given = splitOptions(connection);
      const searchPath = `${assertSafeSqlName(name)}${extensions ? `,${extensions}` : ''}`;
      p = newPool({
        ...settings.pool,
        connectionString: given.connectionString,
        options: `${given.options} -c search_path=${searchPath}`.trim(), // the last -c wins
        Client: schemaClient(name),
      } as pg.PoolConfig);
      schemaPools.set(name, p);
    }
    return p;
  };

  const poolFor = (target: SqlTarget): Pool => {
    if (target.kind !== 'database') return main;
    let p = tenantPools.get(target.name);
    if (!p) {
      const url = new URL(connection);
      url.pathname = `/${assertSafeSqlName(target.name)}`;
      p = newPool({ ...settings.pool, connectionString: url.toString() });
      tenantPools.set(target.name, p);
    }
    return p;
  };
  const qi = (n: string) => `"${n}"`;
  const table = (target: SqlTarget, name: string) =>
    target.kind === 'schema' ? `${qi(assertSafeSqlName(target.name))}.${qi(name)}` : qi(name);

  async function tx<T>(target: SqlTarget, fn: (c: PoolClient) => Promise<T>): Promise<T> {
    const client = await poolFor(target).connect();
    try {
      await client.query('BEGIN');
      const out = await fn(client);
      await client.query('COMMIT');
      return out;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }
  /** DDL under a transaction-scoped advisory lock: concurrent "create if missing" never collides. */
  const ddl = (target: SqlTarget, statements: string[]) =>
    tx(target, async (c) => {
      await c.query('SELECT pg_advisory_xact_lock(hashtext($1))', [DDL_LOCK]);
      for (const s of statements) await c.query(s);
    });

  /** One at a time between servers, so nobody sees a new schema / database before its owner mark. */
  async function locked<T>(name: string, fn: (c: PoolClient) => Promise<T>): Promise<T> {
    const client = await main.connect();
    let unlocked = false;
    try {
      await client.query('SELECT pg_advisory_lock(7262, hashtext($1))', [name]);
      try {
        return await fn(client);
      } finally {
        unlocked = await client.query('SELECT pg_advisory_unlock(7262, hashtext($1))', [name]).then(() => true, () => false);
      }
    } finally {
      client.release(!unlocked);
    }
  }

  const MARK = 'node-tenant:';
  const KINDS = {
    schema: { keyword: 'SCHEMA', find: `SELECT obj_description(oid, 'pg_namespace') AS mark FROM pg_namespace WHERE nspname = $1` },
    database: { keyword: 'DATABASE', find: `SELECT shobj_description(oid, 'pg_database') AS mark FROM pg_database WHERE datname = $1` },
  } as const;
  const setMark = (c: PoolClient, kind: keyof typeof KINDS, name: string, tenantId: string) =>
    c.query(`COMMENT ON ${KINDS[kind].keyword} ${qi(name)} IS '${`${MARK}${tenantId}`.replace(/'/g, "''")}'`);

  /** Create the schema / database, or check that the existing one is this tenant's. */
  async function claim(kind: keyof typeof KINDS, name: string, owner: SqlOwner | undefined, create: string): Promise<void> {
    assertSafeSqlName(name);
    await locked(name, async (c) => {
      const found = (await c.query(KINDS[kind].find, [name])).rows[0] as { mark: string | null } | undefined;
      if (!found) {
        await c.query(create);
        if (owner) await setMark(c, kind, name, owner.tenantId);
        return;
      }
      if (!owner || found.mark === `${MARK}${owner.tenantId}`) return;
      const marked = found.mark?.startsWith(MARK);
      if (!marked && (owner.existing || settings.adoptExisting)) {
        // Made before 0.2.4, or by you. Marking needs ownership; without it, it stays unmarked.
        await setMark(c, kind, name, owner.tenantId).catch(() => undefined);
        return;
      }
      throw Object.assign(
        new Error(
          `[tenant-postgres] The ${kind} "${name}" already exists and belongs to ${marked ? 'another tenant' : 'something else'}. ` +
            'Use another slug or dbPrefix' + (marked ? '.' : ', or set adoptExisting: true if it is really this tenant\'s.'),
        ),
        { code: 'TENANT_NAME_RESERVED' },
      );
    });
  }

  /** True when the schema / database carries another tenant's mark: it must not be dropped. */
  async function isForeign(kind: keyof typeof KINDS, name: string, owner?: SqlOwner): Promise<boolean> {
    const mark = (await main.query(KINDS[kind].find, [name])).rows[0]?.mark as string | undefined;
    const foreign = !!owner && !!mark?.startsWith(MARK) && mark !== `${MARK}${owner.tenantId}`;
    if (foreign) console.warn(`[tenant-postgres] Not dropping the ${kind} "${name}": it belongs to another tenant.`);
    return foreign;
  }

  const dialect: SqlDialect<Pool> = {
    name: 'postgres',
    displayName: 'PostgreSQL',
    packageName: '@node-tenant/tenant-postgres',
    capabilities: { tenantId: true, schema: true, database: true, migrations: true },

    async query(target, sql, params = []) {
      const r = await poolFor(target).query(sql, params);
      return { rows: r.rows, affected: r.rowCount ?? 0 };
    },
    transaction: (target, fn) =>
      tx(target, (c) => fn(async (sql, params = []) => {
        const r = await c.query(sql, params);
        return { rows: r.rows, affected: r.rowCount ?? 0 };
      })),

    qi,
    table,
    param: (i) => `$${i}`,
    limit: (n) => ` LIMIT ${n}`,
    forUpdate: { suffix: 'FOR UPDATE' },
    jsonParam: (p) => `${p}::jsonb`,
    parseJson: (v) => (typeof v === 'string' ? JSON.parse(v) : (v as Record<string, unknown>)),
    jsonEquals: (field, value, next) => ({ sql: `"data" -> ${next()} = ${next()}::jsonb`, params: [field, JSON.stringify(value)] }),
    jsonIsNull: (field, next) => ({
      sql: `("data" -> ${next()} IS NULL OR "data" -> ${next()} = 'null'::jsonb)`,
      params: [field, field],
    }),
    jsonOrder: (field, dir, next) => ({ sql: `"data" -> ${next()} ${dir}`, params: [field] }),

    ensureControlTables: (prefix) =>
      ddl({ kind: 'main' }, prefixControlTables([
        `CREATE TABLE IF NOT EXISTS "tenants" (
          "id" VARCHAR(64) PRIMARY KEY, "name" TEXT NOT NULL, "slug" VARCHAR(64) NOT NULL UNIQUE,
          "strategy" VARCHAR(16) NOT NULL, "status" VARCHAR(16) NOT NULL, "organization_id" VARCHAR(64),
          "config" JSONB, "metadata" JSONB, "created_at" TIMESTAMPTZ NOT NULL, "updated_at" TIMESTAMPTZ NOT NULL)`,
        `CREATE TABLE IF NOT EXISTS "tenant_organizations" (
          "id" VARCHAR(64) PRIMARY KEY, "name" TEXT NOT NULL, "slug" VARCHAR(64) NOT NULL UNIQUE, "metadata" JSONB,
          "created_at" TIMESTAMPTZ NOT NULL, "updated_at" TIMESTAMPTZ NOT NULL)`,
        `CREATE TABLE IF NOT EXISTS "tenant_domains" (
          "id" VARCHAR(64) PRIMARY KEY, "tenant_id" VARCHAR(64) NOT NULL, "domain" VARCHAR(255) NOT NULL UNIQUE,
          "is_primary" BOOLEAN NOT NULL, "created_at" TIMESTAMPTZ NOT NULL)`,
        `CREATE TABLE IF NOT EXISTS "tenant_relationships" (
          "id" VARCHAR(64) PRIMARY KEY, "source_tenant_id" VARCHAR(64) NOT NULL, "target_tenant_id" VARCHAR(64) NOT NULL,
          "type" VARCHAR(32) NOT NULL, "metadata" JSONB, "created_at" TIMESTAMPTZ NOT NULL)`,
        `CREATE TABLE IF NOT EXISTS "resource_shares" (
          "id" VARCHAR(64) PRIMARY KEY, "resource_type" VARCHAR(128) NOT NULL, "resource_id" VARCHAR(255) NOT NULL,
          "owner_tenant_id" VARCHAR(64) NOT NULL, "target_tenant_id" VARCHAR(64) NOT NULL, "permission" VARCHAR(16) NOT NULL,
          "expires_at" TIMESTAMPTZ, "metadata" JSONB, "created_at" TIMESTAMPTZ NOT NULL)`,
        `CREATE TABLE IF NOT EXISTS "audit_logs" (
          "id" VARCHAR(64) PRIMARY KEY, "tenant_id" VARCHAR(64) NOT NULL, "action" VARCHAR(128) NOT NULL,
          "actor_id" VARCHAR(255), "resource_type" VARCHAR(128), "resource_id" VARCHAR(255), "metadata" JSONB,
          "created_at" TIMESTAMPTZ NOT NULL)`,
        `CREATE INDEX IF NOT EXISTS "audit_logs_tenant_idx" ON "audit_logs" ("tenant_id", "created_at")`,
        `CREATE INDEX IF NOT EXISTS "resource_shares_lookup_idx" ON "resource_shares" ("resource_type", "resource_id", "target_tenant_id")`,
      ], prefix)),
    ensureDataTable: (target, name) =>
      ddl(target, [
        `CREATE TABLE IF NOT EXISTS ${table(target, name)} (
          "seq" BIGSERIAL PRIMARY KEY, "id" VARCHAR(64) NOT NULL UNIQUE,
          "tenant_id" VARCHAR(64) NOT NULL, "data" JSONB NOT NULL)`,
        `CREATE INDEX IF NOT EXISTS ${qi(`${name}_tenant_idx`)} ON ${table(target, name)} ("tenant_id")`,
      ]),
    async listDataTables(target) {
      const schemaExpr = target.kind === 'schema' ? '$1' : 'current_schema()';
      const params = target.kind === 'schema' ? [target.name] : [];
      const r = await poolFor(target).query(
        `SELECT table_name FROM information_schema.columns
         WHERE table_schema = ${schemaExpr} AND column_name IN ('seq', 'id', 'tenant_id', 'data')
         GROUP BY table_name HAVING COUNT(DISTINCT column_name) = 4`,
        params,
      );
      return r.rows.map((row) => String(row.table_name));
    },

    createSchema: (name, owner) => claim('schema', name, owner, `CREATE SCHEMA ${qi(name)}`),
    async dropSchema(name, owner) {
      if (await isForeign('schema', assertSafeSqlName(name), owner)) return;
      const p = schemaPools.get(name);
      if (p) {
        schemaPools.delete(name);
        await endPool(p);
      }
      await ddl({ kind: 'main' }, [`DROP SCHEMA IF EXISTS ${qi(assertSafeSqlName(name))} CASCADE`]);
    },
    // CREATE DATABASE cannot run inside a transaction
    createDatabase: (name, owner) => claim('database', name, owner, `CREATE DATABASE ${qi(name)} TEMPLATE template1`),
    async dropDatabase(name, owner) {
      if (await isForeign('database', assertSafeSqlName(name), owner)) return;
      const p = tenantPools.get(name);
      if (p) {
        tenantPools.delete(name);
        await endPool(p); // every connection closed before FORCE, or it would be killed mid-close
      }
      await main.query(`DROP DATABASE IF EXISTS ${qi(name)} WITH (FORCE)`);
    },

    async runMigration(target, sqlText, record) {
      // schema: a pool pinned to the tenant's schema, so unqualified names land there
      const pool = target.kind === 'schema' ? schemaPool(target.name) : poolFor(target);
      if (!record) {
        await pool.query(sqlText);
        return false;
      }
      // The file and its record in one transaction: both are saved, or neither.
      const client = await pool.connect();
      let broken = false;
      try {
        await client.query('BEGIN');
        await client.query(sqlText);
        await client.query('RESET search_path'); // a dump file may have changed it
        await client.query(record.sql, record.params);
        await client.query('COMMIT');
        return true;
      } catch (err) {
        await client.query('ROLLBACK').catch(() => (broken = true));
        // CREATE INDEX CONCURRENTLY, VACUUM, COMMIT in a DO block: they can't run inside a transaction.
        const code = (err as { code?: string }).code;
        if (code !== '25001' && code !== '2D000') throw err;
        await client.query(sqlText);
        return false;
      } finally {
        client.release(broken);
      }
    },
    ensureMigrationsTable: (target) =>
      ddl(target, [
        `CREATE TABLE IF NOT EXISTS ${table(target, '_tenant_migrations')} ("name" VARCHAR(255) PRIMARY KEY, "applied_at" TIMESTAMPTZ NOT NULL)`,
      ]),

    /** switchTo(): always a Pool — for a schema tenant, one pinned to its schema. Nothing to release. */
    connection: async (target) => (target.kind === 'schema' ? schemaPool(target.name) : poolFor(target)),

    isUniqueViolation: (err) => (err as { code?: string })?.code === '23505',
    isMissingTable: (err) => (err as { code?: string } | null)?.code === '42P01',
    async mainNames() {
      const r = await main.query('SELECT current_database() AS database, current_schema() AS schema');
      return r.rows[0];
    },
    async migrationLock(key, fn) {
      const client = await main.connect();
      let unlocked = false;
      try {
        await client.query('SELECT pg_advisory_lock(7261, hashtext($1))', [key]);
        try {
          return await fn();
        } finally {
          unlocked = await client.query('SELECT pg_advisory_unlock(7261, hashtext($1))', [key]).then(() => true, () => false);
        }
      } finally {
        client.release(!unlocked); // closing the connection also frees the lock
      }
    },
    async close() {
      for (const p of [...tenantPools.values(), ...schemaPools.values()]) await endPool(p);
      tenantPools.clear();
      schemaPools.clear();
      await endPool(main);
    },
  };
  return dialect;
}

/**
 * PostgreSQL adapter — one factory for storage, tenant.db(), strategies and migrations.
 *
 * ```js
 * const tenant = createTenant({
 *   strategy: 'tenantId',
 *   resolver: 'subdomain',
 *   adapter: createPostgresAdapter({ connection: 'postgres://user:pass@localhost:5432/myapp' }),
 * });
 * ```
 * - tenantId: one database, every row has `tenant_id`.
 * - schema: one schema per tenant, `<dbPrefix><slug>` (default `tenant_<slug>`).
 * - database: one database per tenant (`CREATE DATABASE … TEMPLATE template1`).
 * - migrations: `*.sql` files in `migrationsFolder`, applied once per tenant (tracked in `_tenant_migrations`).
 */
export function createPostgresAdapter(options: PostgresAdapterOptions): TenantDBAdapter<Record<string, unknown>, Pool> {
  if (!options?.connection) throw new Error('[tenant-postgres] createPostgresAdapter() needs { connection: "postgres://…/myapp" }');
  return createSqlAdapter(createPostgresDialect(options.connection, options), options);
}
