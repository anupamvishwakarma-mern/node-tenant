import pg from 'pg';
import type { Pool, PoolClient } from 'pg';
export type { Pool as PostgresPool };
import type { TenantAdapterOptions, TenantDBAdapter } from '@node-tenant/tenant-core';
import { createSqlAdapter, assertSafeSqlName, type SqlDialect, type SqlTarget } from '@node-tenant/tenant-core/sql';

export type PostgresAdapterOptions = TenantAdapterOptions;

const DDL_LOCK = 'node_tenant_ddl';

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
export function createPostgresDialect(connection: string): SqlDialect<Pool> {
  const main = newPool({ connectionString: connection });
  const tenantPools = new Map<string, Pool>();
  const schemaPools = new Map<string, Pool>();

  /** A pool whose every connection is pinned to one schema by the server (`-c search_path=…`). */
  const schemaPool = (name: string): Pool => {
    let p = schemaPools.get(name);
    if (!p) {
      p = newPool({ connectionString: connection, options: `-c search_path=${assertSafeSqlName(name)}` });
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
      p = newPool({ connectionString: url.toString() });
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

    ensureControlTables: () =>
      ddl({ kind: 'main' }, [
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
      ]),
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

    async createSchema(name) {
      assertSafeSqlName(name);
      // Look first: CREATE SCHEMA IF NOT EXISTS needs the CREATE right even when the schema exists.
      const exists = await main.query('SELECT 1 FROM pg_namespace WHERE nspname = $1', [name]);
      if (!exists.rowCount) await ddl({ kind: 'main' }, [`CREATE SCHEMA IF NOT EXISTS ${qi(name)}`]);
    },
    async dropSchema(name) {
      const p = schemaPools.get(name);
      if (p) {
        schemaPools.delete(name);
        await endPool(p);
      }
      await ddl({ kind: 'main' }, [`DROP SCHEMA IF EXISTS ${qi(assertSafeSqlName(name))} CASCADE`]);
    },
    async createDatabase(name) {
      assertSafeSqlName(name);
      const exists = await main.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);
      if (exists.rowCount) return;
      try {
        await main.query(`CREATE DATABASE ${qi(name)} TEMPLATE template1`); // cannot run inside a transaction
      } catch (err) {
        // created concurrently: duplicate_database, or the unique index of pg_database
        if (!['42P04', '23505'].includes((err as { code?: string }).code ?? '')) throw err;
      }
    },
    async dropDatabase(name) {
      assertSafeSqlName(name);
      const p = tenantPools.get(name);
      if (p) {
        tenantPools.delete(name);
        await endPool(p); // every connection closed before FORCE, or it would be killed mid-close
      }
      await main.query(`DROP DATABASE IF EXISTS ${qi(name)} WITH (FORCE)`);
    },

    async runMigration(target, sqlText) {
      // schema: a pool pinned to the tenant's schema, so unqualified names land there
      await (target.kind === 'schema' ? schemaPool(target.name) : poolFor(target)).query(sqlText);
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
  return createSqlAdapter(createPostgresDialect(options.connection), options);
}
