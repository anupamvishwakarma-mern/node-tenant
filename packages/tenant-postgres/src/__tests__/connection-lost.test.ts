/** Needs TENANT_TEST_PG_URL. The server closes connections (restart, failover): the app must keep running. */
import { describe, it, expect, afterAll, beforeAll } from 'vitest';
import pg from 'pg';
import { createPostgresDialect } from '../adapter.js';

const URL_ENV = process.env['TENANT_TEST_PG_URL'];

describe.skipIf(!URL_ENV)('a connection closed by the PostgreSQL server', () => {
  const name = `lost_${Date.now().toString(36)}`;
  let admin: pg.Client;
  let dialect: ReturnType<typeof createPostgresDialect>;
  const uncaught: unknown[] = [];
  const onUncaught = (e: unknown) => uncaught.push(e);
  const main = { kind: 'main' } as const;
  const kill = () => admin.query('SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1', [name]);
  const wait = () => new Promise((r) => setTimeout(r, 300));

  beforeAll(async () => {
    admin = new pg.Client({ connectionString: URL_ENV });
    await admin.connect();
    await admin.query(`CREATE DATABASE ${name}`);
    const url = new URL(URL_ENV!);
    url.pathname = `/${name}`;
    dialect = createPostgresDialect(url.toString());
    process.on('uncaughtException', onUncaught);
  });
  afterAll(async () => {
    await dialect.close();
    await admin.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
    await admin.end();
    process.off('uncaughtException', onUncaught);
  });

  it('idle: nothing crashes, and the next query gets a new connection', async () => {
    await dialect.query(main, 'SELECT 1');
    await kill();
    await wait();
    expect(uncaught).toEqual([]);
    expect((await dialect.query(main, 'SELECT 1 AS n')).rows).toEqual([{ n: 1 }]);
  });

  it('inside a transaction: the transaction fails, nothing crashes', async () => {
    const work = dialect.transaction(main, async (exec) => {
      await exec('SELECT 1');
      await kill();
      await wait(); // the connection is lost while no query is running
      await exec('SELECT 2');
    });
    await expect(work).rejects.toThrow();
    expect(uncaught).toEqual([]);
    expect((await dialect.query(main, 'SELECT 1 AS n')).rows).toEqual([{ n: 1 }]);
  });
});
