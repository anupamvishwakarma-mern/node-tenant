/** Needs TENANT_TEST_MSSQL_URL. mssql stops a request after 15 seconds; a migration may take longer. */
import { describe, it, expect, afterAll, beforeAll } from 'vitest';
import sql from 'mssql';
import { createSqlServerDialect, parseSqlServerUrl } from '../adapter.js';

const URL_ENV = process.env['TENANT_TEST_MSSQL_URL'];

describe.skipIf(!URL_ENV)('SQL Server: a migration that takes longer than 15 seconds', () => {
  const name = `long_${Date.now().toString(36)}`;
  let admin: sql.ConnectionPool;
  let dialect: ReturnType<typeof createSqlServerDialect>;
  const slow = (table: string) => `CREATE TABLE ${table} (id INT); WAITFOR DELAY '00:00:17'; INSERT INTO ${table} VALUES (1);`;

  beforeAll(async () => {
    admin = await new sql.ConnectionPool(parseSqlServerUrl(URL_ENV!)).connect();
    await admin.request().query(`CREATE DATABASE [${name}]`);
    dialect = createSqlServerDialect(Object.assign(new URL(URL_ENV!), { pathname: `/${name}` }).toString());
    await dialect.createSchema!('acme');
    await dialect.createDatabase!(`${name}_t`);
  }, 60_000);
  afterAll(async () => {
    await dialect.close();
    for (const d of [name, `${name}_t`]) await admin.request().query(`ALTER DATABASE [${d}] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [${d}]`);
    await admin.close();
  }, 60_000);

  it('works for the main database, a schema and a tenant database, also while the lock is held', async () => {
    const targets = [{ kind: 'main' }, { kind: 'schema', name: 'acme' }, { kind: 'database', name: `${name}_t` }] as const;
    await Promise.all([
      ...targets.map((t) => dialect.migrationLock!(t.kind, () => dialect.runMigration(t, slow('notes')))),
      // another server waits for the same lock longer than 15 seconds
      new Promise((r) => setTimeout(r, 1000)).then(() => dialect.migrationLock!('main', async () => undefined)),
    ]);
    for (const [t, table] of [[targets[0], 'dbo.notes'], [targets[1], 'acme.notes'], [targets[2], 'dbo.notes']] as const) {
      const where = t.kind === 'database' ? t : ({ kind: 'main' } as const);
      expect((await dialect.query(where, `SELECT COUNT(*) AS n FROM ${table}`)).rows).toEqual([{ n: 1 }]);
    }
  }, 60_000);
});
