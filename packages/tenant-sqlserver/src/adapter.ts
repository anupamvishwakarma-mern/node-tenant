import sql from 'mssql';
import type { ConnectionPool, config as MssqlConfig } from 'mssql';
import type { TenantAdapterOptions, TenantDBAdapter } from '@node-tenant/tenant-core';
import { createSqlAdapter, assertSafeSqlName, type SqlDialect, type SqlResult, type SqlTarget } from '@node-tenant/tenant-core/sql';

export type SqlServerAdapterOptions = TenantAdapterOptions;

const BIN = 'COLLATE Latin1_General_BIN2'; // case-sensitive, like every other adapter

/** Parse `mssql://user:pass@host:port/database?encrypt=false&trustServerCertificate=true`. */
export function parseSqlServerUrl(connection: string): MssqlConfig {
  const url = new URL(connection);
  if (url.protocol !== 'mssql:' && url.protocol !== 'sqlserver:') {
    throw new Error('[tenant-sqlserver] connection must look like mssql://user:pass@host:1433/database');
  }
  const q = url.searchParams;
  return {
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    server: url.hostname,
    port: url.port ? Number(url.port) : 1433,
    database: decodeURIComponent(url.pathname.replace(/^\//, '')) || undefined,
    options: {
      encrypt: q.get('encrypt') !== 'false',
      trustServerCertificate: q.get('trustServerCertificate') === 'true',
    },
  };
}

function toResult(r: sql.IResult<Record<string, unknown>>): SqlResult {
  return { rows: (r.recordset ?? []) as Record<string, unknown>[], affected: (r.rowsAffected ?? []).reduce((a, b) => a + b, 0) };
}

/** Build the SQL Server dialect for the shared SQL engine. */
export function createSqlServerDialect(connection: string): SqlDialect<ConnectionPool> {
  const base = parseSqlServerUrl(connection);
  const pools = new Map<string, Promise<ConnectionPool>>(); // '' = main database
  const open = (database?: string) => {
    const key = database ?? '';
    let p = pools.get(key);
    if (!p) {
      p = new sql.ConnectionPool({ ...base, ...(database ? { database } : {}) }).connect();
      p.catch(() => pools.delete(key));
      pools.set(key, p);
    }
    return p;
  };
  const poolFor = (target: SqlTarget) => (target.kind === 'database' ? open(assertSafeSqlName(target.name)) : open());

  const qi = (n: string) => `[${n}]`;
  const table = (target: SqlTarget, name: string) =>
    target.kind === 'schema' ? `${qi(assertSafeSqlName(target.name))}.${qi(name)}` : qi(name);
  const objName = (target: SqlTarget, name: string) => (target.kind === 'schema' ? `${target.name}.${name}` : name);
  const migrator = (schema: string) => `${assertSafeSqlName(schema)}_migrator`;

  const bind = (req: sql.Request, params: unknown[]) => {
    params.forEach((v, i) => req.input(`p${i + 1}`, v as never));
    return req;
  };
  async function tx<T>(target: SqlTarget, fn: (run: (s: string, params?: unknown[]) => Promise<SqlResult>) => Promise<T>): Promise<T> {
    const t = new sql.Transaction(await poolFor(target));
    await t.begin();
    try {
      const out = await fn(async (s, params = []) => toResult(await bind(new sql.Request(t), params).query(s)));
      await t.commit();
      return out;
    } catch (err) {
      await t.rollback().catch(() => undefined);
      throw err;
    }
  }
  /** DDL under an exclusive app lock: concurrent "create if missing" never collides. */
  const ddl = (target: SqlTarget, statements: string[]) =>
    tx(target, async (run) => {
      await run("EXEC sp_getapplock @Resource = 'node_tenant_ddl', @LockMode = 'Exclusive', @LockOwner = 'Transaction'");
      for (const s of statements) await run(s);
    });

  const dialect: SqlDialect<ConnectionPool> = {
    name: 'sqlserver',
    displayName: 'SQL Server',
    packageName: '@node-tenant/tenant-sqlserver',
    capabilities: { tenantId: true, schema: true, database: true, migrations: true },

    async query(target, s, params = []) {
      return toResult(await bind((await poolFor(target)).request(), params).query(s));
    },
    transaction: (target, fn) => tx(target, (run) => fn(run)),

    qi,
    table,
    param: (i) => `@p${i}`,
    limit: (n) => ` OFFSET 0 ROWS FETCH NEXT ${n} ROWS ONLY`,
    forUpdate: { tableHint: 'WITH (UPDLOCK, ROWLOCK)' },
    jsonParam: (p) => p,
    parseJson: (v) => (typeof v === 'string' ? JSON.parse(v) : (v as Record<string, unknown>)),
    jsonEquals: (field, value, next) => {
      const type = typeof value === 'string' ? 1 : typeof value === 'number' ? 2 : 3;
      const text = typeof value === 'string' ? value : JSON.stringify(value);
      return {
        sql: `EXISTS (SELECT 1 FROM OPENJSON([data]) WHERE [key] ${BIN} = ${next()} AND [type] = ${next()} AND [value] ${BIN} = ${next()})`,
        params: [field, type, text],
      };
    },
    jsonIsNull: (field, next) => ({
      sql: `NOT EXISTS (SELECT 1 FROM OPENJSON([data]) WHERE [key] ${BIN} = ${next()} AND [type] <> 0)`,
      params: [field],
    }),
    jsonOrder: (field, dir, next) => ({
      sql: `TRY_CONVERT(float, JSON_VALUE([data], ${next()})) ${dir}, JSON_VALUE([data], ${next()}) ${BIN} ${dir}`,
      params: [`$.${field}`, `$.${field}`],
    }),

    ensureControlTables: () => {
      const t = (name: string, cols: string) => `IF OBJECT_ID(N'${name}', N'U') IS NULL CREATE TABLE ${qi(name)} (${cols})`;
      return ddl({ kind: 'main' }, [
        t('tenants', `[id] VARCHAR(64) PRIMARY KEY, [name] NVARCHAR(400) NOT NULL, [slug] VARCHAR(64) NOT NULL UNIQUE,
          [strategy] VARCHAR(16) NOT NULL, [status] VARCHAR(16) NOT NULL, [organization_id] VARCHAR(64),
          [config] NVARCHAR(MAX), [metadata] NVARCHAR(MAX), [created_at] DATETIME2(3) NOT NULL, [updated_at] DATETIME2(3) NOT NULL`),
        t('tenant_organizations', `[id] VARCHAR(64) PRIMARY KEY, [name] NVARCHAR(400) NOT NULL, [slug] VARCHAR(64) NOT NULL UNIQUE,
          [metadata] NVARCHAR(MAX), [created_at] DATETIME2(3) NOT NULL, [updated_at] DATETIME2(3) NOT NULL`),
        t('tenant_domains', `[id] VARCHAR(64) PRIMARY KEY, [tenant_id] VARCHAR(64) NOT NULL, [domain] VARCHAR(255) NOT NULL UNIQUE,
          [is_primary] BIT NOT NULL, [created_at] DATETIME2(3) NOT NULL`),
        t('tenant_relationships', `[id] VARCHAR(64) PRIMARY KEY, [source_tenant_id] VARCHAR(64) NOT NULL, [target_tenant_id] VARCHAR(64) NOT NULL,
          [type] VARCHAR(32) NOT NULL, [metadata] NVARCHAR(MAX), [created_at] DATETIME2(3) NOT NULL`),
        t('resource_shares', `[id] VARCHAR(64) PRIMARY KEY, [resource_type] NVARCHAR(128) NOT NULL, [resource_id] NVARCHAR(255) NOT NULL,
          [owner_tenant_id] VARCHAR(64) NOT NULL, [target_tenant_id] VARCHAR(64) NOT NULL, [permission] VARCHAR(16) NOT NULL,
          [expires_at] DATETIME2(3), [metadata] NVARCHAR(MAX), [created_at] DATETIME2(3) NOT NULL`),
        t('audit_logs', `[id] VARCHAR(64) PRIMARY KEY, [tenant_id] VARCHAR(64) NOT NULL, [action] NVARCHAR(128) NOT NULL,
          [actor_id] NVARCHAR(255), [resource_type] NVARCHAR(128), [resource_id] NVARCHAR(255), [metadata] NVARCHAR(MAX),
          [created_at] DATETIME2(3) NOT NULL`),
        `IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'audit_logs_tenant_idx') CREATE INDEX [audit_logs_tenant_idx] ON [audit_logs] ([tenant_id], [created_at])`,
      ]);
    },
    ensureDataTable: (target, name) =>
      ddl(target, [
        `IF OBJECT_ID(N'${objName(target, name)}', N'U') IS NULL BEGIN
           CREATE TABLE ${table(target, name)} ([seq] BIGINT IDENTITY(1,1) PRIMARY KEY, [id] VARCHAR(64) NOT NULL UNIQUE,
             [tenant_id] VARCHAR(64) NOT NULL, [data] NVARCHAR(MAX) NOT NULL);
           CREATE INDEX ${qi(`${name}_tenant_idx`)} ON ${table(target, name)} ([tenant_id]);
         END`,
      ]),
    async listDataTables(target) {
      const schemaExpr = target.kind === 'schema' ? '@p1' : 'SCHEMA_NAME()';
      const r = await dialect.query(
        target,
        `SELECT TABLE_NAME AS t FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = ${schemaExpr} AND COLUMN_NAME IN ('seq', 'id', 'tenant_id', 'data')
         GROUP BY TABLE_NAME HAVING COUNT(DISTINCT COLUMN_NAME) = 4`,
        target.kind === 'schema' ? [target.name] : [],
      );
      return r.rows.map((row) => String(row['t']));
    },

    async createSchema(name) {
      assertSafeSqlName(name);
      const user = migrator(name);
      await ddl({ kind: 'main' }, [
        `IF SCHEMA_ID(N'${name}') IS NULL EXEC('CREATE SCHEMA ${qi(name)}')`,
        // A login-less user whose default schema is this tenant's schema: migrations run AS this user,
        // so unqualified table names land in the tenant's schema (SQL Server has no search_path).
        `IF USER_ID(N'${user}') IS NULL CREATE USER ${qi(user)} WITHOUT LOGIN WITH DEFAULT_SCHEMA = ${qi(name)}`,
        `GRANT CREATE TABLE, CREATE VIEW, CREATE PROCEDURE, CREATE FUNCTION TO ${qi(user)}`,
        `GRANT ALTER, SELECT, INSERT, UPDATE, DELETE, REFERENCES, EXECUTE ON SCHEMA::${qi(name)} TO ${qi(user)}`,
      ]);
    },
    async dropSchema(name) {
      assertSafeSqlName(name);
      const user = migrator(name);
      await ddl({ kind: 'main' }, [
        `DECLARE @s NVARCHAR(MAX) = N'';
         SELECT @s += N'ALTER TABLE ' + QUOTENAME(sc.name) + N'.' + QUOTENAME(t.name) + N' DROP CONSTRAINT ' + QUOTENAME(f.name) + N';'
           FROM sys.foreign_keys f JOIN sys.tables t ON f.parent_object_id = t.object_id JOIN sys.schemas sc ON t.schema_id = sc.schema_id
           WHERE sc.name = N'${name}';
         SELECT @s += N'DROP VIEW ' + QUOTENAME(sc.name) + N'.' + QUOTENAME(v.name) + N';'
           FROM sys.views v JOIN sys.schemas sc ON v.schema_id = sc.schema_id WHERE sc.name = N'${name}';
         SELECT @s += N'DROP TABLE ' + QUOTENAME(sc.name) + N'.' + QUOTENAME(t.name) + N';'
           FROM sys.tables t JOIN sys.schemas sc ON t.schema_id = sc.schema_id WHERE sc.name = N'${name}';
         EXEC sp_executesql @s;`,
        `IF USER_ID(N'${user}') IS NOT NULL DROP USER ${qi(user)}`,
        `IF SCHEMA_ID(N'${name}') IS NOT NULL EXEC('DROP SCHEMA ${qi(name)}')`,
      ]);
    },
    async createDatabase(name) {
      assertSafeSqlName(name);
      await dialect.query({ kind: 'main' }, `IF DB_ID(N'${name}') IS NULL CREATE DATABASE ${qi(name)}`); // not in a transaction
    },
    async dropDatabase(name) {
      assertSafeSqlName(name);
      const p = pools.get(name);
      if (p) {
        pools.delete(name);
        await (await p).close();
      }
      await dialect.query(
        { kind: 'main' },
        `IF DB_ID(N'${name}') IS NOT NULL BEGIN
           ALTER DATABASE ${qi(name)} SET SINGLE_USER WITH ROLLBACK IMMEDIATE;
           DROP DATABASE ${qi(name)};
         END`,
      );
    },

    async runMigration(target, sqlText) {
      if (target.kind !== 'schema') {
        await (await poolFor(target)).request().batch(sqlText);
        return;
      }
      // Dedicated connection: an impersonated (EXECUTE AS) connection never returns to the shared pool.
      const one = await new sql.ConnectionPool({ ...base, pool: { max: 1, min: 0 } }).connect();
      try {
        await one.request().batch(`EXECUTE AS USER = N'${migrator(target.name)}';\n${sqlText}\n;REVERT;`);
      } finally {
        await one.close();
      }
    },
    ensureMigrationsTable: (target) =>
      ddl(target, [
        `IF OBJECT_ID(N'${objName(target, '_tenant_migrations')}', N'U') IS NULL
           CREATE TABLE ${table(target, '_tenant_migrations')} ([name] NVARCHAR(255) PRIMARY KEY, [applied_at] DATETIME2(3) NOT NULL)`,
      ]),

    connection: (target) => poolFor(target),
    isUniqueViolation: (err) => {
      const e = err as { number?: number; originalError?: { info?: { number?: number } } } | null;
      const n = e?.number ?? e?.originalError?.info?.number;
      return n === 2627 || n === 2601;
    },
    async close() {
      for (const p of pools.values()) await (await p).close().catch(() => undefined);
      pools.clear();
    },
  };
  return dialect;
}

/**
 * SQL Server adapter — one factory for storage, tenant.db(), strategies and migrations.
 *
 * ```js
 * const tenant = createTenant({
 *   strategy: 'tenantId',
 *   resolver: 'subdomain',
 *   adapter: createSqlServerAdapter({ connection: 'mssql://sa:pass@localhost:1433/myapp?encrypt=false' }),
 * });
 * ```
 * - tenantId: one database, every row has `tenant_id`.
 * - schema: one schema per tenant, `<dbPrefix><slug>` (`CREATE SCHEMA [slug]`).
 * - database: one database per tenant.
 * - migrations: `*.sql` files (no `GO` separators), applied once per tenant.
 */
export function createSqlServerAdapter(options: SqlServerAdapterOptions): TenantDBAdapter<Record<string, unknown>, ConnectionPool> {
  if (!options?.connection) throw new Error('[tenant-sqlserver] createSqlServerAdapter() needs { connection: "mssql://…/myapp" }');
  return createSqlAdapter(createSqlServerDialect(options.connection), options);
}
