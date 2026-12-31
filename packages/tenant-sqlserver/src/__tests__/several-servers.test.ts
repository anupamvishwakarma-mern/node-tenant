/** Needs TENANT_TEST_MSSQL_URL. Several app servers share one SQL Server, and logins with few rights. */
import { describe, it, expect, afterAll, beforeAll } from 'vitest';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sql from 'mssql';
import { createTenant } from '@node-tenant/tenant-core';
import { createSqlServerAdapter, createSqlServerDialect, parseSqlServerUrl } from '../adapter.js';

const URL_ENV = process.env['TENANT_TEST_MSSQL_URL'];

describe.skipIf(!URL_ENV)('SQL Server: several app servers', () => {
  const name = `multi_${Date.now().toString(36)}`;
  const main = { kind: 'main' } as const;
  let admin: sql.ConnectionPool;
  let folder: string;
  const url = () => Object.assign(new URL(URL_ENV!), { pathname: `/${name}` }).toString();
  const server = (strategy: 'tenantId' | 'schema' | 'database', dbPrefix = `${name}_`) =>
    createTenant({ strategy, adapter: createSqlServerAdapter({ connection: url(), dbPrefix, migrationsFolder: folder }) });

  beforeAll(async () => {
    admin = await new sql.ConnectionPool(parseSqlServerUrl(URL_ENV!)).connect();
    await admin.request().query(`CREATE DATABASE [${name}]`);
    folder = await mkdtemp(join(tmpdir(), 'mssql-multi-'));
    // no unique key: running the file twice would leave two rows
    await writeFile(join(folder, '001.sql'), "IF OBJECT_ID('runs') IS NULL CREATE TABLE runs (n INT); WAITFOR DELAY '00:00:01'; INSERT INTO runs VALUES (1);");
  }, 60_000);
  afterAll(async () => {
    const dbs = await admin.request().query(`SELECT name FROM sys.databases WHERE name LIKE '${name}%'`);
    for (const d of dbs.recordset) await admin.request().query(`ALTER DATABASE [${d.name}] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [${d.name}]`);
    await admin.request().query(`IF SUSER_ID(N'${name}') IS NOT NULL DROP LOGIN [${name}]`);
    await admin.close();
    await rm(folder, { recursive: true, force: true });
  }, 60_000);

  it('two servers migrate at the same time: each file runs once', async () => {
    const [a, b] = [server('tenantId'), server('tenantId')];
    await a.ensureTenant({ name: 'A', slug: 'acme' });
    await Promise.all([a.migrate('acme'), b.migrate('acme')]);
    const d = createSqlServerDialect(url());
    expect((await d.query(main, 'SELECT COUNT(*) AS n FROM runs')).rows).toEqual([{ n: 1 }]);
    await Promise.all([a.close(), b.close(), d.close()]);
  }, 60_000);

  it('migrationLock: one at a time per key, other keys do not wait, and an error frees it', async () => {
    const [a, b] = [createSqlServerDialect(url()), createSqlServerDialect(url())];
    const log: string[] = [];
    const job = (d: typeof a, key: string, id: string, ms: number) =>
      d.migrationLock!(key, async () => {
        log.push(`${id}+`);
        await new Promise((r) => setTimeout(r, ms));
        log.push(`${id}-`);
        return id;
      });
    await expect(a.migrationLock!('k', async () => { throw new Error('bad file'); })).rejects.toThrow('bad file');
    const first = job(a, 'k', '1', 1500);
    await new Promise((r) => setTimeout(r, 400));
    expect(await Promise.all([first, job(b, 'k', '2', 10), job(b, 'other', '3', 10)])).toEqual(['1', '2', '3']);
    expect(log).toEqual(['1+', '3+', '3-', '1-', '2+', '2-']);
    await Promise.all([a.close(), b.close()]);
  }, 60_000);

  it('another server deletes a tenant and creates it again: the first server goes on', async () => {
    const [a, b] = [server('schema'), server('schema')];
    await a.ensureTenant({ name: 'S', slug: 'shop' });
    await a.runAsTenant('shop', () => a.db('notes').insert({ n: 1 }));
    await b.deleteTenant('shop', { deleteData: true });
    await b.ensureTenant({ name: 'S', slug: 'shop' });
    await a.runAsTenant('shop', async () => {
      await a.db('notes').insert({ n: 2 });
      expect(await a.db('notes').count()).toBe(1);
    });
    await Promise.all([a.close(), b.close()]);
  }, 60_000);

  it('a tenant can never use the main database or schema', async () => {
    const d = createSqlServerDialect(url());
    expect(await d.mainNames!()).toEqual({ database: name, schema: 'dbo' });
    await d.close();
    for (const [strategy, slug] of [['database', name], ['schema', 'dbo']] as const) {
      const t = server(strategy, '');
      await expect(t.addTenant({ name: 'x', slug })).rejects.toMatchObject({ code: 'TENANT_NAME_RESERVED' });
      await t.close();
    }
    expect((await admin.request().query(`SELECT DB_ID(N'${name}') AS id`)).recordset[0].id).not.toBeNull();
  }, 60_000);

  it('a login without CREATE rights can use a schema and database that exist', async () => {
    const d = createSqlServerDialect(url());
    await d.query(main, 'CREATE SCHEMA by_dba');
    await d.createDatabase!(`${name}_db`);
    await admin.request().query(`CREATE LOGIN [${name}] WITH PASSWORD = 'Low_rights_pw1!'`);
    await d.query(main, `CREATE USER [${name}] FOR LOGIN [${name}]; GRANT SELECT ON SCHEMA::by_dba TO [${name}]`);
    const low = createSqlServerDialect(Object.assign(new URL(url()), { username: name, password: 'Low_rights_pw1!' }).toString());
    await low.createSchema!('by_dba');
    await low.createDatabase!(`${name}_db`);
    await expect(low.createSchema!('new_one')).rejects.toThrow(/CREATE SCHEMA failed|permission/i);
    await expect(low.createDatabase!(`${name}_new`)).rejects.toThrow(/permission/i);
    await d.createSchema!('by_dba'); // with rights: adds the migration user that was missing
    expect((await d.query(main, "SELECT USER_ID('by_dba_migrator') AS id")).rows[0]!['id']).not.toBeNull();
    await Promise.all([low.close(), d.close()]);
  }, 60_000);
});
