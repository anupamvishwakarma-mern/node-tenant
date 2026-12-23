/** The old createSQLServerDatabaseAdapter() on a real server. Skipped unless TENANT_TEST_MSSQL_URL is set. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sql from 'mssql';
import type { Tenant } from '@node-tenant/tenant-core';
import { createSQLServerDatabaseAdapter, parseSqlServerUrl } from '../index.js';

const URL_ = process.env['TENANT_TEST_MSSQL_URL'];

describe.skipIf(!URL_)('createSQLServerDatabaseAdapter (legacy) on SQL Server', () => {
  const id = Date.now().toString(36);
  const DB = `legacy_${id}`;
  const connect = (database: string) => new sql.ConnectionPool({ ...parseSqlServerUrl(URL_!), database }).connect();
  const make = (slug: string, strategy: Tenant['strategy']): Tenant => ({
    id: slug, slug: `${slug}_${id}`, name: slug, strategy, status: 'active', config: {},
  });
  let master: sql.ConnectionPool;
  let admin: sql.ConnectionPool;
  let folder: string;
  const tables = async (pool: sql.ConnectionPool) =>
    (await pool.request().query('SELECT SCHEMA_NAME(schema_id) + \'.\' + name AS n FROM sys.tables ORDER BY 1')).recordset.map((r) => r.n as string);

  beforeAll(async () => {
    master = await connect('master');
    await master.request().query(`CREATE DATABASE [${DB}]`);
    admin = await connect(DB);
    folder = await mkdtemp(join(tmpdir(), 'legacy-mssql-'));
    await writeFile(join(folder, '001.sql'), 'CREATE TABLE notes (id INT PRIMARY KEY, body NVARCHAR(50))');
    await writeFile(join(folder, '002.sql'), "INSERT INTO notes VALUES (1, 'hi')");
  }, 60_000);
  afterAll(async () => {
    await admin.close();
    await master.request().query(`ALTER DATABASE [${DB}] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [${DB}]`);
    await master.close();
    await rm(folder, { recursive: true, force: true });
  }, 60_000);

  it('schema: migrations land in each tenant schema, and delete removes a schema with tables', async () => {
    const databases = createSQLServerDatabaseAdapter({ adminPool: admin });
    const [a, b] = [make('a', 'schema'), make('b', 'schema')];
    for (const t of [a, b]) {
      await databases.createTenantDatabase(t);
      await databases.migrateTenant(t, folder);
    }
    expect(await tables(admin)).toEqual([`${a.slug}.notes`, `${b.slug}.notes`]);
    await databases.deleteTenantDatabase(a);
    expect(await tables(admin)).toEqual([`${b.slug}.notes`]);
    await databases.deleteTenantDatabase(a); // a retry is safe
    await databases.deleteTenantDatabase(b);
  }, 60_000);

  it('schema: a failing migration throws and does not harm the admin pool', async () => {
    const databases = createSQLServerDatabaseAdapter({ adminPool: admin });
    const t = make('bad', 'schema');
    await databases.createTenantDatabase(t);
    const bad = await mkdtemp(join(tmpdir(), 'legacy-mssql-bad-'));
    await writeFile(join(bad, '001.sql'), 'SELECT * FROM does_not_exist');
    await expect(databases.migrateTenant(t, bad)).rejects.toThrow(/does_not_exist/);
    expect((await admin.request().query('SELECT USER_NAME() AS u')).recordset[0].u).toBe('dbo');
    await databases.deleteTenantDatabase(t);
    await rm(bad, { recursive: true, force: true });
  }, 60_000);

  it('database without getTenantPool: migrate, seed and switchTenant use the tenant database', async () => {
    const databases = createSQLServerDatabaseAdapter({ adminPool: admin });
    const t = make('c', 'database');
    const before = await tables(admin);
    await databases.createTenantDatabase(t);
    await databases.migrateTenant(t, folder);
    await databases.seedTenant(t, async (pool) => {
      await (pool as sql.ConnectionPool).request().query("INSERT INTO notes VALUES (2, 'seed')");
    });
    expect(await tables(admin)).toEqual(before);
    const [pool, again] = (await Promise.all([databases.switchTenant(t), databases.switchTenant(t)])) as sql.ConnectionPool[];
    expect(again).toBe(pool);
    expect((await pool!.request().query('SELECT DB_NAME() AS db, COUNT(*) AS n FROM notes')).recordset).toEqual([{ db: `tenant_${t.slug}`, n: 2 }]);
    // the caller may close it; the next call opens a new one
    await pool!.close();
    const fresh = (await databases.switchTenant(t)) as sql.ConnectionPool;
    expect((await fresh.request().query('SELECT DB_NAME() AS db')).recordset).toEqual([{ db: `tenant_${t.slug}` }]);
    await databases.deleteTenantDatabase(t);
    await databases.deleteTenantDatabase(t); // a retry is safe
    expect((await master.request().query(`SELECT DB_ID(N'tenant_${t.slug}') AS id`)).recordset).toEqual([{ id: null }]);
  }, 60_000);

  it('database with getTenantPool: your pool is used, and stays open', async () => {
    const t = make('d', 'database');
    let own: sql.ConnectionPool | undefined;
    const databases = createSQLServerDatabaseAdapter({ adminPool: admin, getTenantPool: () => own! });
    await databases.createTenantDatabase(t);
    own = await connect(`tenant_${t.slug}`);
    await databases.migrateTenant(t, folder);
    expect(await databases.switchTenant(t)).toBe(own);
    expect(await tables(own)).toEqual(['dbo.notes']);
    await own.close();
    await databases.deleteTenantDatabase(t);
  }, 60_000);
});
