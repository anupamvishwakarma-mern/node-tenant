import { createHash } from 'node:crypto';
import mysql from 'mysql2/promise';
import type { Pool, PoolOptions, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import type { TenantAdapterOptions, TenantDBAdapter } from '@node-tenant/tenant-core';
import { createSqlAdapter, prefixControlTables, type SqlTableOptions, assertSafeSqlName, type SqlDialect, type SqlOwner, type SqlResult, type SqlTarget } from '@node-tenant/tenant-core/sql';

export interface MysqlAdapterOptions extends TenantAdapterOptions, SqlTableOptions {
  /**
   * mysql2 pool settings. They apply to the main pool and to every tenant pool. Tenant pools keep at most
   * 1 idle connection for 10 s by default, so many tenants don't use up the server's connections.
   */
  pool?: Pick<PoolOptions, 'connectionLimit' | 'maxIdle' | 'idleTimeout' | 'connectTimeout' | 'ssl'>;
  /** Use a tenant database that already exists and was not made by this adapter. Default: refuse it. */
  adoptExisting?: boolean;
}

/** Holds the id of the tenant a database belongs to. */
const OWNER_TABLE = '_tenant_owner';
/** Seconds DROP DATABASE waits for open transactions. MySQL's own default is one year. */
const DROP_WAIT = 30;

const SCHEMA_REASON = 'MySQL schemas are databases';

function toResult(res: unknown): SqlResult {
  if (Array.isArray(res)) return { rows: res as RowDataPacket[], affected: 0 };
  return { rows: [], affected: (res as ResultSetHeader).affectedRows ?? 0 };
}

/** Build the MySQL dialect for the shared SQL engine. */
export function createMysqlDialect(
  connection: string,
  settings: Pick<MysqlAdapterOptions, 'pool' | 'adoptExisting'> = {},
): SqlDialect<Pool> {
  // stringifyObjects: an object passed as a value must never become SQL (`{ id: 1 }` → `\`id\` = 1`).
  const base: PoolOptions = {
    uri: connection, timezone: 'Z', supportBigNumbers: true, bigNumberStrings: false, stringifyObjects: true,
  };
  const main = mysql.createPool({ ...base, ...settings.pool });
  const tenantPools = new Map<string, Pool>();
  const poolFor = (target: SqlTarget): Pool => {
    if (target.kind === 'schema') throw new Error(`[tenant-mysql] ${SCHEMA_REASON} — use the 'database' strategy.`);
    if (target.kind === 'main') return main;
    let p = tenantPools.get(target.name);
    if (!p) {
      p = mysql.createPool({ ...base, maxIdle: 1, idleTimeout: 10_000, ...settings.pool, database: assertSafeSqlName(target.name) });
      tenantPools.set(target.name, p);
    }
    return p;
  };
  const qi = (n: string) => `\`${n}\``;
  const noSchemas = async () => {
    throw new Error(`[tenant-mysql] ${SCHEMA_REASON} — use the 'database' strategy.`);
  };

  /** The tenant id written in the database, `null` when it has no mark. */
  async function ownerOf(name: string): Promise<string | null> {
    try {
      const [rows] = await main.query(`SELECT \`tenant_id\` FROM ${qi(name)}.${qi(OWNER_TABLE)} LIMIT 1`);
      return ((rows as RowDataPacket[])[0]?.['tenant_id'] as string | undefined) ?? null;
    } catch (err) {
      if ((err as { code?: string }).code === 'ER_NO_SUCH_TABLE') return null;
      throw err;
    }
  }
  const mark = async (name: string, tenantId: string) => {
    await main.query(`CREATE TABLE IF NOT EXISTS ${qi(name)}.${qi(OWNER_TABLE)} (\`tenant_id\` VARCHAR(64) NOT NULL PRIMARY KEY)`);
    await main.query(`INSERT IGNORE INTO ${qi(name)}.${qi(OWNER_TABLE)} (\`tenant_id\`) VALUES (?)`, [tenantId]);
  };

  /** One at a time between servers, so nobody sees a new database before its owner mark. */
  async function locked<T>(name: string, fn: () => Promise<T>): Promise<T> {
    const conn = await main.getConnection();
    const lock = `node_tenant_db_${createHash('sha1').update(name).digest('hex').slice(0, 40)}`;
    let unlocked = false;
    try {
      const [rows] = await conn.query('SELECT GET_LOCK(?, 60) AS ok', [lock]);
      if ((rows as RowDataPacket[])[0]?.['ok'] !== 1) throw new Error(`[tenant-mysql] The database "${name}" is busy.`);
      try {
        return await fn();
      } finally {
        unlocked = await conn.query('SELECT RELEASE_LOCK(?)', [lock]).then(() => true, () => false);
      }
    } finally {
      if (unlocked) conn.release();
      else conn.destroy();
    }
  }

  /** Create the tenant's database, or check that the existing one is its own. */
  async function claim(name: string, owner?: SqlOwner): Promise<void> {
    // Look first: CREATE DATABASE IF NOT EXISTS needs the CREATE right even when the database exists.
    const [rows] = await main.query('SELECT 1 FROM information_schema.schemata WHERE SCHEMA_NAME = ?', [name]);
    if (!(rows as RowDataPacket[]).length) {
      await main.query(`CREATE DATABASE IF NOT EXISTS ${qi(name)}`);
      if (owner) await mark(name, owner.tenantId);
      return;
    }
    if (!owner) return;
    const found = await ownerOf(name);
    if (found === owner.tenantId) return;
    if (found === null && (owner.existing || settings.adoptExisting)) {
      // Made before 0.2.4, or by you. Without the right to create the mark it stays unmarked.
      await mark(name, owner.tenantId).catch(() => undefined);
      return;
    }
    throw Object.assign(
      new Error(
        `[tenant-mysql] The database "${name}" already exists and belongs to ${found ? 'another tenant' : 'something else'}. ` +
          'Use another slug or dbPrefix' + (found ? '.' : ", or set adoptExisting: true if it is really this tenant's."),
      ),
      { code: 'TENANT_NAME_RESERVED' },
    );
  }

  const dialect: SqlDialect<Pool> = {
    name: 'mysql',
    displayName: 'MySQL',
    packageName: '@node-tenant/tenant-mysql',
    capabilities: { tenantId: true, schema: false, database: true, migrations: true },
    unsupportedReason: { schema: SCHEMA_REASON },

    async query(target, sql, params = []) {
      const [res] = await poolFor(target).query(sql, params);
      return toResult(res);
    },
    async transaction(target, fn) {
      const conn = await poolFor(target).getConnection();
      try {
        await conn.beginTransaction();
        const out = await fn(async (sql, params = []) => toResult((await conn.query(sql, params))[0]));
        await conn.commit();
        return out;
      } catch (err) {
        await conn.rollback().catch(() => undefined);
        throw err;
      } finally {
        conn.release();
      }
    },

    qi,
    table: (target, name) => {
      if (target.kind === 'schema') throw new Error(`[tenant-mysql] ${SCHEMA_REASON}`);
      return qi(name); // main and tenant databases: the pool already points at the right database
    },
    param: () => '?',
    limit: (n) => ` LIMIT ${n}`,
    forUpdate: { suffix: 'FOR UPDATE' },
    jsonParam: (p) => p,
    parseJson: (v) => (typeof v === 'string' ? JSON.parse(v) : (v as Record<string, unknown>)),
    jsonEquals: (field, value, next) => ({
      sql: `JSON_EXTRACT(\`data\`, ${next()}) = CAST(${next()} AS JSON)`,
      params: [`$.${field}`, JSON.stringify(value)],
    }),
    jsonIsNull: (field, next) => ({
      sql: `(JSON_EXTRACT(\`data\`, ${next()}) IS NULL OR JSON_TYPE(JSON_EXTRACT(\`data\`, ${next()})) = 'NULL')`,
      params: [`$.${field}`, `$.${field}`],
    }),
    jsonOrder: (field, dir, next) => ({ sql: `JSON_EXTRACT(\`data\`, ${next()}) ${dir}`, params: [`$.${field}`] }),

    async ensureControlTables(prefix) {
      const ddl = [
        `CREATE TABLE IF NOT EXISTS \`tenants\` (
          \`id\` VARCHAR(64) PRIMARY KEY, \`name\` TEXT NOT NULL, \`slug\` VARCHAR(64) NOT NULL UNIQUE,
          \`strategy\` VARCHAR(16) NOT NULL, \`status\` VARCHAR(16) NOT NULL, \`organization_id\` VARCHAR(64),
          \`config\` JSON, \`metadata\` JSON, \`created_at\` DATETIME(3) NOT NULL, \`updated_at\` DATETIME(3) NOT NULL)`,
        `CREATE TABLE IF NOT EXISTS \`tenant_organizations\` (
          \`id\` VARCHAR(64) PRIMARY KEY, \`name\` TEXT NOT NULL, \`slug\` VARCHAR(64) NOT NULL UNIQUE, \`metadata\` JSON,
          \`created_at\` DATETIME(3) NOT NULL, \`updated_at\` DATETIME(3) NOT NULL)`,
        `CREATE TABLE IF NOT EXISTS \`tenant_domains\` (
          \`id\` VARCHAR(64) PRIMARY KEY, \`tenant_id\` VARCHAR(64) NOT NULL, \`domain\` VARCHAR(255) NOT NULL UNIQUE,
          \`is_primary\` BOOLEAN NOT NULL, \`created_at\` DATETIME(3) NOT NULL)`,
        `CREATE TABLE IF NOT EXISTS \`tenant_relationships\` (
          \`id\` VARCHAR(64) PRIMARY KEY, \`source_tenant_id\` VARCHAR(64) NOT NULL, \`target_tenant_id\` VARCHAR(64) NOT NULL,
          \`type\` VARCHAR(32) NOT NULL, \`metadata\` JSON, \`created_at\` DATETIME(3) NOT NULL)`,
        `CREATE TABLE IF NOT EXISTS \`resource_shares\` (
          \`id\` VARCHAR(64) PRIMARY KEY, \`resource_type\` VARCHAR(128) NOT NULL, \`resource_id\` VARCHAR(255) NOT NULL,
          \`owner_tenant_id\` VARCHAR(64) NOT NULL, \`target_tenant_id\` VARCHAR(64) NOT NULL, \`permission\` VARCHAR(16) NOT NULL,
          \`expires_at\` DATETIME(3), \`metadata\` JSON, \`created_at\` DATETIME(3) NOT NULL,
          INDEX \`resource_shares_lookup_idx\` (\`resource_type\`, \`resource_id\`, \`target_tenant_id\`))`,
        `CREATE TABLE IF NOT EXISTS \`audit_logs\` (
          \`id\` VARCHAR(64) PRIMARY KEY, \`tenant_id\` VARCHAR(64) NOT NULL, \`action\` VARCHAR(128) NOT NULL,
          \`actor_id\` VARCHAR(255), \`resource_type\` VARCHAR(128), \`resource_id\` VARCHAR(255), \`metadata\` JSON,
          \`created_at\` DATETIME(3) NOT NULL, INDEX \`audit_logs_tenant_idx\` (\`tenant_id\`, \`created_at\`))`,
      ];
      for (const s of prefixControlTables(ddl, prefix)) await main.query(s);
    },
    async ensureDataTable(target, name) {
      await poolFor(target).query(
        `CREATE TABLE IF NOT EXISTS ${qi(name)} (
          \`seq\` BIGINT AUTO_INCREMENT PRIMARY KEY, \`id\` VARCHAR(64) NOT NULL UNIQUE,
          \`tenant_id\` VARCHAR(64) NOT NULL, \`data\` JSON NOT NULL, INDEX \`tenant_idx\` (\`tenant_id\`))`,
      );
    },
    async listDataTables(target) {
      const [rows] = await poolFor(target).query(
        `SELECT TABLE_NAME AS t FROM information_schema.columns
         WHERE TABLE_SCHEMA = DATABASE() AND COLUMN_NAME IN ('seq', 'id', 'tenant_id', 'data')
         GROUP BY TABLE_NAME HAVING COUNT(DISTINCT COLUMN_NAME) = 4`,
      );
      return (rows as RowDataPacket[]).map((r) => String(r['t']));
    },

    createSchema: noSchemas,
    dropSchema: noSchemas,
    createDatabase: (name, owner) => locked(assertSafeSqlName(name), () => claim(name, owner)),
    async dropDatabase(name, owner) {
      assertSafeSqlName(name);
      const found = owner ? await ownerOf(name) : null;
      if (owner && found !== null && found !== owner.tenantId) {
        console.warn(`[tenant-mysql] Not dropping the database "${name}": it belongs to another tenant.`);
        return;
      }
      const p = tenantPools.get(name);
      if (p) {
        tenantPools.delete(name);
        await p.end();
      }
      const conn = await main.getConnection();
      try {
        await conn.query(`SET SESSION lock_wait_timeout = ${DROP_WAIT}`);
        await conn.query(`DROP DATABASE IF EXISTS ${qi(name)}`);
      } catch (err) {
        if ((err as { code?: string }).code !== 'ER_LOCK_WAIT_TIMEOUT') throw err;
        throw new Error(
          `[tenant-mysql] Could not drop "${name}": a transaction on it stayed open for ${DROP_WAIT} s. End it and delete the tenant again.`,
          { cause: err },
        );
      } finally {
        conn.destroy(); // never hand the changed session setting back to the pool
      }
    },

    async runMigration(target, sqlText) {
      if (target.kind === 'schema') throw new Error(`[tenant-mysql] ${SCHEMA_REASON}`);
      // A dedicated connection with multipleStatements, only for trusted migration files.
      const conn = await mysql.createConnection({
        ...base,
        ...(target.kind === 'database' ? { database: assertSafeSqlName(target.name) } : {}),
        multipleStatements: true,
      });
      try {
        await conn.query(sqlText);
      } finally {
        await conn.end();
      }
    },
    async ensureMigrationsTable(target) {
      await poolFor(target).query(
        'CREATE TABLE IF NOT EXISTS `_tenant_migrations` (`name` VARCHAR(255) PRIMARY KEY, `applied_at` DATETIME(3) NOT NULL)',
      );
    },

    connection: async (target) => poolFor(target),
    isUniqueViolation: (err) => (err as { code?: string })?.code === 'ER_DUP_ENTRY',
    isMissingTable: (err) => (err as { code?: string } | null)?.code === 'ER_NO_SUCH_TABLE',
    async mainNames() {
      const [rows] = await main.query('SELECT DATABASE() AS db');
      return { database: (rows as RowDataPacket[])[0]?.['db'] ?? undefined };
    },
    async migrationLock(key, fn) {
      const conn = await main.getConnection();
      const name = `node_tenant_${createHash('sha1').update(key).digest('hex')}`; // at most 64 characters
      let unlocked = false;
      try {
        const [rows] = await conn.query('SELECT GET_LOCK(?, 3600) AS ok', [name]);
        if ((rows as RowDataPacket[])[0]?.['ok'] !== 1) throw new Error('[tenant-mysql] Another server is still running migrations.');
        try {
          return await fn();
        } finally {
          unlocked = await conn.query('SELECT RELEASE_LOCK(?)', [name]).then(() => true, () => false);
        }
      } finally {
        if (unlocked) conn.release();
        else conn.destroy(); // closing the connection also frees the lock
      }
    },
    async close() {
      for (const p of tenantPools.values()) await p.end();
      tenantPools.clear();
      await main.end();
    },
  };
  return dialect;
}

/**
 * MySQL adapter — one factory for storage, tenant.db(), strategies and migrations.
 *
 * ```js
 * const tenant = createTenant({
 *   strategy: 'tenantId',
 *   resolver: 'subdomain',
 *   adapter: createMysqlAdapter({ connection: 'mysql://user:pass@localhost:3306/myapp' }),
 * });
 * ```
 * - tenantId: one database, every row has `tenant_id`.
 * - database: one database per tenant, `<dbPrefix><slug>` (default `tenant_<slug>`).
 * - schema: NOT supported — MySQL schemas are databases (startup error).
 * - migrations: `*.sql` files in `migrationsFolder`, applied once per tenant.
 */
export function createMysqlAdapter(options: MysqlAdapterOptions): TenantDBAdapter<Record<string, unknown>, Pool> {
  if (!options?.connection) throw new Error('[tenant-mysql] createMysqlAdapter() needs { connection: "mysql://…/myapp" }');
  return createSqlAdapter(createMysqlDialect(options.connection, options), options);
}
