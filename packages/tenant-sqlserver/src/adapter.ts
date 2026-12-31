import sql from 'mssql';
import type { ConnectionPool, config as MssqlConfig } from 'mssql';
import type { TenantAdapterOptions, TenantDBAdapter } from '@node-tenant/tenant-core';
import { createSqlAdapter, prefixControlTables, type SqlTableOptions, assertSafeSqlName, type SqlDialect, type SqlOwner, type SqlResult, type SqlTarget } from '@node-tenant/tenant-core/sql';

export interface SqlServerAdapterOptions extends TenantAdapterOptions, SqlTableOptions {
  /**
   * Let a new tenant take over a schema / database that exists but has no owner mark (made by you, or by
   * 0.2.3 and older). Default: false. A schema / database marked for another tenant is never taken over.
   */
  adoptExisting?: boolean;
}

const BIN = 'COLLATE Latin1_General_BIN2'; // case-sensitive, like every other adapter

/** Extended property on a tenant's schema / database: which tenant it was made for. */
const OWNER = 'node_tenant_owner';
const MARK = 'node-tenant:';

/**
 * Parse `mssql://user:pass@host:port/database?encrypt=false&trustServerCertificate=true`.
 * Also read: instanceName, domain, appName, multiSubnetFailover, connectionTimeout, requestTimeout,
 * poolMax, poolMin. Names and true / false ignore case.
 */
export function parseSqlServerUrl(connection: string): MssqlConfig {
  const url = new URL(connection);
  if (url.protocol !== 'mssql:' && url.protocol !== 'sqlserver:') {
    throw new Error('[tenant-sqlserver] connection must look like mssql://user:pass@host:1433/database');
  }
  const config: MssqlConfig = {
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    server: url.hostname,
    database: decodeURIComponent(url.pathname.replace(/^\//, '')) || undefined,
  };
  const options: NonNullable<MssqlConfig['options']> = { encrypt: true, trustServerCertificate: false };
  const pool: NonNullable<MssqlConfig['pool']> = {};
  for (const [name, value] of url.searchParams) {
    const bool = () => {
      const v = value.toLowerCase();
      if (v !== 'true' && v !== 'false') throw new Error(`[tenant-sqlserver] ${name} must be true or false, got "${value}".`);
      return v === 'true';
    };
    const num = () => {
      const n = Number(value);
      if (!value || !Number.isInteger(n) || n < 0) throw new Error(`[tenant-sqlserver] ${name} must be a whole number, got "${value}".`);
      return n;
    };
    switch (name.toLowerCase()) {
      case 'encrypt': options['encrypt'] = bool(); break;
      case 'trustservercertificate': options['trustServerCertificate'] = bool(); break;
      case 'multisubnetfailover': (options as Record<string, unknown>)['multiSubnetFailover'] = bool(); break;
      case 'instancename': options['instanceName'] = value; break;
      case 'appname': options['appName'] = value; break;
      case 'domain': config.domain = value; break;
      case 'connectiontimeout': config.connectionTimeout = num(); break;
      case 'requesttimeout': config.requestTimeout = num(); break;
      case 'poolmax': pool.max = num(); break;
      case 'poolmin': pool.min = num(); break;
      default: console.warn(`[tenant-sqlserver] Unknown connection string option "${name}" is ignored.`);
    }
  }
  if (url.port) config.port = Number(url.port);
  else if (!options['instanceName']) config.port = 1433; // a named instance is found by its name
  config.options = options;
  if (Object.keys(pool).length) config.pool = pool;
  return config;
}

function toResult(r: sql.IResult<Record<string, unknown>>): SqlResult {
  return { rows: (r.recordset ?? []) as Record<string, unknown>[], affected: (r.rowsAffected ?? []).reduce((a, b) => a + b, 0) };
}

/** Build the SQL Server dialect for the shared SQL engine, from a URL or an `mssql` config. */
export function createSqlServerDialect(
  connection: string | MssqlConfig,
  settings: Pick<SqlServerAdapterOptions, 'adoptExisting'> = {},
): SqlDialect<ConnectionPool> {
  const base = typeof connection === 'string' ? parseSqlServerUrl(connection) : connection;
  const pools = new Map<string, Promise<ConnectionPool>>(); // '' = main database
  const open = (database?: string) => {
    const key = database ?? '';
    let p = pools.get(key);
    if (!p) {
      const pool = new sql.ConnectionPool({ ...base, ...(database ? { database } : {}) });
      pool.on('error', () => undefined); // a lost idle connection must not stop the process; the pool replaces it
      p = pool.connect();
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

  /**
   * Run slow work on its own connection without a time limit. mssql stops a normal request after 15 seconds:
   * too short for a migration on a big table, or for CREATE DATABASE on a busy server.
   */
  async function noTimeLimit(database: string | undefined, sqlText: string): Promise<void> {
    const one = new sql.ConnectionPool({ ...base, ...(database ? { database } : {}), requestTimeout: 0, pool: { max: 1, min: 0 } });
    one.on('error', () => undefined);
    await one.connect();
    try {
      await one.request().batch(sqlText);
    } finally {
      await one.close();
    }
  }

  const main: SqlTarget = { kind: 'main' };
  const notYours = (kind: string, name: string, marked: boolean) =>
    Object.assign(
      new Error(
        `[tenant-sqlserver] The ${kind} "${name}" already exists and ${marked ? 'belongs to another tenant' : 'was not made for this tenant'}. ` +
          'Use another slug or dbPrefix' + (marked ? '.' : ", or set adoptExisting: true if it is really this tenant's."),
      ),
      { code: 'TENANT_NAME_RESERVED' },
    );
  /** May this tenant use an existing schema / database with this mark? Returns true if it must be marked now. */
  const claimExisting = (kind: string, name: string, mark: string | null | undefined, owner: SqlOwner | undefined) => {
    if (!owner || mark === `${MARK}${owner.tenantId}`) return false;
    const marked = !!mark?.startsWith(MARK);
    if (!marked && (owner.existing || settings.adoptExisting)) return true;
    throw notYours(kind, name, marked);
  };
  const SCHEMA_MARK = `SELECT CAST(value AS NVARCHAR(128)) AS mark FROM sys.extended_properties
                       WHERE class = 3 AND major_id = SCHEMA_ID(@p1) AND name = '${OWNER}'`;
  const markSchema = `EXEC sys.sp_addextendedproperty @name = N'${OWNER}', @value = @p1, @level0type = N'SCHEMA', @level0name = @p2`;
  const databaseExists = async (name: string) =>
    (await dialect.query(main, 'SELECT DB_ID(@p1) AS id', [name])).rows[0]!['id'] != null;
  const databaseMark = async (name: string) =>
    (await dialect.query(main, `SELECT CAST(value AS NVARCHAR(128)) AS mark FROM ${qi(name)}.sys.extended_properties WHERE class = 0 AND name = '${OWNER}'`))
      .rows[0]?.['mark'] as string | undefined;
  const markDatabase = (name: string, tenantId: string) =>
    dialect.query(main, `EXEC ${qi(name)}.sys.sp_addextendedproperty @name = N'${OWNER}', @value = @p1`, [`${MARK}${tenantId}`]);
  const isForeign = (kind: string, name: string, mark: string | null | undefined, owner: SqlOwner | undefined) => {
    const foreign = !!owner && !!mark?.startsWith(MARK) && mark !== `${MARK}${owner.tenantId}`;
    if (foreign) console.warn(`[tenant-sqlserver] Not dropping the ${kind} "${name}": it belongs to another tenant.`);
    return foreign;
  };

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
    // FETCH NEXT 0 is an error in SQL Server, so limit 0 skips every row instead
    limit: (n) => (Number(n) === 0 ? ' OFFSET 9223372036854775807 ROWS FETCH NEXT 1 ROWS ONLY' : ` OFFSET 0 ROWS FETCH NEXT ${n} ROWS ONLY`),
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

    ensureControlTables: (prefix) => {
      const t = (name: string, cols: string) => `IF OBJECT_ID(N'${name}', N'U') IS NULL CREATE TABLE ${qi(name)} (${cols})`;
      return ddl({ kind: 'main' }, prefixControlTables([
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
      ], prefix));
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

    async createSchema(name, owner) {
      assertSafeSqlName(name);
      const user = migrator(name);
      // Look first: a login without CREATE rights may use a schema that is already there.
      const { rows } = await dialect.query(
        main,
        `SELECT SCHEMA_ID(@p1) AS id, USER_ID(@p2) AS migrator, HAS_PERMS_BY_NAME(DB_NAME(), 'DATABASE', 'ALTER ANY USER') AS canAdd`,
        [name, user],
      );
      const found = rows[0]!;
      if (found['id'] != null) {
        const mark = (await dialect.query(main, SCHEMA_MARK, [name])).rows[0]?.['mark'] as string | undefined;
        if (claimExisting('schema', name, mark, owner)) {
          // Marking needs rights on the schema; without them it stays unmarked.
          await dialect.query(main, markSchema, [`${MARK}${owner!.tenantId}`, name]).catch(() => undefined);
        }
        if (found['migrator'] != null || !found['canAdd']) return;
      }
      await tx(main, async (run) => {
        await run("EXEC sp_getapplock @Resource = 'node_tenant_ddl', @LockMode = 'Exclusive', @LockOwner = 'Transaction'");
        if ((await run('SELECT SCHEMA_ID(@p1) AS id', [name])).rows[0]!['id'] == null) {
          await run(`EXEC('CREATE SCHEMA ${qi(name)}')`);
          if (owner) await run(markSchema, [`${MARK}${owner.tenantId}`, name]);
        } else {
          claimExisting('schema', name, (await run(SCHEMA_MARK, [name])).rows[0]?.['mark'] as string | undefined, owner);
        }
        // A login-less user whose default schema is this tenant's schema: migrations run AS this user,
        // so unqualified table names land in the tenant's schema (SQL Server has no search_path).
        await run(`IF USER_ID(N'${user}') IS NULL CREATE USER ${qi(user)} WITHOUT LOGIN WITH DEFAULT_SCHEMA = ${qi(name)}`);
        await run(`GRANT CREATE TABLE, CREATE VIEW, CREATE PROCEDURE, CREATE FUNCTION TO ${qi(user)}`);
        await run(`GRANT ALTER, SELECT, INSERT, UPDATE, DELETE, REFERENCES, EXECUTE ON SCHEMA::${qi(name)} TO ${qi(user)}`);
      });
    },
    async dropSchema(name, owner) {
      assertSafeSqlName(name);
      const mark = (await dialect.query(main, SCHEMA_MARK, [name])).rows[0]?.['mark'] as string | undefined;
      if (isForeign('schema', name, mark, owner)) return;
      const user = migrator(name);
      const inSchema = (view: string) => `FROM ${view} o WHERE o.schema_id = SCHEMA_ID(N'${name}')`;
      const onTables = (view: string) =>
        `SELECT N'ALTER TABLE ' + QUOTENAME(N'${name}') + N'.' + QUOTENAME(t.name) + N' DROP CONSTRAINT ' + QUOTENAME(o.name)
           FROM ${view} o JOIN sys.tables t ON o.parent_object_id = t.object_id WHERE t.schema_id = SCHEMA_ID(N'${name}')`;
      const drop = (kind: string, view: string, where = '') =>
        `SELECT N'DROP ${kind} ' + QUOTENAME(N'${name}') + N'.' + QUOTENAME(o.name) ${inSchema(view)}${where}`;
      const statements = [
        onTables('sys.foreign_keys'),
        onTables('sys.check_constraints'),
        onTables('sys.default_constraints'),
        drop('SYNONYM', 'sys.synonyms'),
        drop('VIEW', 'sys.views'),
        drop('PROCEDURE', 'sys.objects', " AND o.type IN ('P', 'PC')"),
        drop('FUNCTION', 'sys.objects', " AND o.type IN ('FN', 'IF', 'TF', 'FS', 'FT')"),
        drop('AGGREGATE', 'sys.objects', " AND o.type = 'AF'"),
        drop('TABLE', 'sys.tables'),
        drop('SEQUENCE', 'sys.sequences'),
        drop('TYPE', 'sys.types', ' AND o.is_user_defined = 1'),
        drop('XML SCHEMA COLLECTION', 'sys.xml_schema_collections'),
      ];
      await ddl(main, [
        // Objects can depend on each other in any order: try each one, and go again while something was dropped.
        `DECLARE @todo TABLE (i INT IDENTITY(1,1), s NVARCHAR(MAX));
         ${statements.map((select) => `INSERT INTO @todo (s) ${select};`).join('\n')}
         DECLARE @i INT, @s NVARCHAR(MAX), @done INT = 1;
         WHILE @done > 0
         BEGIN
           SET @done = 0; SET @i = 0;
           WHILE 1 = 1
           BEGIN
             SET @s = NULL;
             SELECT TOP 1 @i = i, @s = s FROM @todo WHERE i > @i ORDER BY i;
             IF @s IS NULL BREAK;
             BEGIN TRY
               EXEC sp_executesql @s;
               DELETE FROM @todo WHERE i = @i;
               SET @done = @done + 1;
             END TRY
             BEGIN CATCH
               IF XACT_STATE() = -1 THROW;
             END CATCH
           END
         END`,
        `IF USER_ID(N'${user}') IS NOT NULL DROP USER ${qi(user)}`,
        `IF SCHEMA_ID(N'${name}') IS NOT NULL EXEC('DROP SCHEMA ${qi(name)}')`,
      ]);
    },
    async createDatabase(name, owner) {
      assertSafeSqlName(name);
      if (!(await databaseExists(name))) {
        try {
          // One at a time between servers: parallel CREATE DATABASE can fail with an error that has no number.
          // The lock ends with this connection.
          const lock = "EXEC sp_getapplock @Resource = 'node_tenant_create_database', @LockMode = 'Exclusive', @LockOwner = 'Session';";
          // CREATE DATABASE fails (1801) when it exists, so only the one who made it marks it here. Not in a transaction.
          const mark = owner
            ? `; EXEC ${qi(name)}.sys.sp_addextendedproperty @name = N'${OWNER}', @value = N'${MARK}${owner.tenantId.replace(/'/g, "''")}'`
            : '';
          await noTimeLimit(undefined, `${lock} IF DB_ID(N'${name}') IS NULL BEGIN CREATE DATABASE ${qi(name)}${mark} END ELSE THROW 51801, 'exists', 1`);
          return;
        } catch (err) {
          const n = (err as { number?: number } | null)?.number;
          if (n !== 1801 && n !== 51801) throw err; // made at the same moment by someone else
        }
      }
      if (!owner) return;
      let mark: string | undefined;
      try {
        mark = await databaseMark(name);
      } catch (err) {
        if (!owner.existing && !settings.adoptExisting) throw err;
        return; // no rights to look inside: the database of a tenant that already exists stays usable
      }
      if (claimExisting('database', name, mark, owner)) await markDatabase(name, owner.tenantId).catch(() => undefined);
    },
    async dropDatabase(name, owner) {
      assertSafeSqlName(name);
      if (await databaseExists(name)) {
        const mark = await databaseMark(name).catch(() => undefined);
        if (isForeign('database', name, mark, owner)) return;
      }
      const p = pools.get(name);
      if (p) {
        pools.delete(name);
        await (await p).close();
      }
      await noTimeLimit(
        undefined,
        `IF DB_ID(N'${name}') IS NOT NULL BEGIN
           ALTER DATABASE ${qi(name)} SET SINGLE_USER WITH ROLLBACK IMMEDIATE;
           DROP DATABASE ${qi(name)};
         END`,
      );
    },

    async runMigration(target, sqlText) {
      if (target.kind === 'schema') {
        // An impersonated (EXECUTE AS) connection must never return to the shared pool.
        await noTimeLimit(undefined, `EXECUTE AS USER = N'${migrator(target.name)}';\n${sqlText}\n;REVERT;`);
      } else {
        await noTimeLimit(target.kind === 'database' ? assertSafeSqlName(target.name) : undefined, sqlText);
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
    isMissingTable: (err) => (err as { number?: number } | null)?.number === 208,
    async mainNames() {
      const r = await dialect.query({ kind: 'main' }, 'SELECT DB_NAME() AS [database], SCHEMA_NAME() AS [schema]');
      return r.rows[0] as { database: string; schema: string };
    },
    async migrationLock(key, fn) {
      const lock = new sql.Transaction(await poolFor({ kind: 'main' })); // the lock lives as long as this transaction
      await lock.begin();
      try {
        // Short waits in a loop: one long wait would hit the 15 second request timeout of mssql.
        for (let status = -1; status < 0; ) {
          const r = await new sql.Request(lock)
            .input('key', `node_tenant_migrate:${key}`)
            .query(
              "DECLARE @r INT; EXEC @r = sp_getapplock @Resource = @key, @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = 5000; SELECT @r AS status",
            );
          status = r.recordset[0].status as number;
          if (status < -1) throw new Error(`[tenant-sqlserver] Could not get the migration lock (sp_getapplock: ${status}).`);
        }
        return await fn();
      } finally {
        await lock.rollback().catch(() => undefined); // nothing to save: it only held the lock
      }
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
  return createSqlAdapter(createSqlServerDialect(options.connection, options), options);
}
