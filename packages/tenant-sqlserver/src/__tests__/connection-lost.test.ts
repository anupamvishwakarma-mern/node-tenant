/** Needs TENANT_TEST_MSSQL_URL. The server closes connections (restart, failover), or two servers do the same work. */
import { describe, it, expect, afterAll, beforeAll } from 'vitest';
import sql from 'mssql';
import { createSqlServerDialect, parseSqlServerUrl } from '../adapter.js';

const URL_ENV = process.env['TENANT_TEST_MSSQL_URL'];

describe.skipIf(!URL_ENV)('SQL Server: lost connections and concurrent work', () => {
  const name = `lost_${Date.now().toString(36)}`;
  let admin: sql.ConnectionPool;
  let dialect: ReturnType<typeof createSqlServerDialect>;
  const uncaught: unknown[] = [];
  const onUncaught = (e: unknown) => uncaught.push(e);
  const main = { kind: 'main' } as const;
  const kill = async () => {
    const r = await admin.request().query(`SELECT session_id AS id FROM sys.dm_exec_sessions WHERE database_id = DB_ID(N'${name}')`);
    for (const { id } of r.recordset) await admin.request().query(`KILL ${Number(id)}`);
    return r.recordset.length;
  };
  const wait = () => new Promise((r) => setTimeout(r, 500));

  beforeAll(async () => {
    admin = await new sql.ConnectionPool(parseSqlServerUrl(URL_ENV!)).connect();
    await admin.request().query(`CREATE DATABASE [${name}]`);
    const url = new URL(URL_ENV!);
    url.pathname = `/${name}`;
    dialect = createSqlServerDialect(url.toString());
    process.on('uncaughtException', onUncaught);
  }, 60_000);
  afterAll(async () => {
    await dialect.close();
    await admin.request().query(`ALTER DATABASE [${name}] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [${name}]`);
    await admin.close();
    process.off('uncaughtException', onUncaught);
  }, 60_000);

  it('idle: nothing crashes, and the next query gets a new connection', async () => {
    await dialect.query(main, 'SELECT 1 AS n');
    expect(await kill()).toBeGreaterThan(0);
    await wait();
    expect(uncaught).toEqual([]);
    expect((await dialect.query(main, 'SELECT 1 AS n')).rows).toEqual([{ n: 1 }]);
  }, 30_000);

  it('inside a transaction: the transaction fails, nothing crashes', async () => {
    const work = dialect.transaction(main, async (exec) => {
      await exec('SELECT 1 AS n');
      expect(await kill()).toBeGreaterThan(0);
      await wait(); // the connection is lost while no query is running
      await exec('SELECT 2 AS n');
    });
    await expect(work).rejects.toThrow();
    expect(uncaught).toEqual([]);
    expect((await dialect.query(main, 'SELECT 1 AS n')).rows).toEqual([{ n: 1 }]);
  }, 30_000);

  it('creating the same database many times at once works, and dropping it twice too', async () => {
    const db = `${name}_x`;
    await Promise.all(Array.from({ length: 6 }, () => dialect.createDatabase!(db)));
    expect((await dialect.query({ kind: 'database', name: db }, 'SELECT DB_NAME() AS n')).rows).toEqual([{ n: db }]);
    await dialect.dropDatabase!(db);
    await dialect.dropDatabase!(db);
    expect((await dialect.query(main, `SELECT DB_ID(N'${db}') AS id`)).rows).toEqual([{ id: null }]);
  }, 60_000);
});
