/** Ownership of schemas / databases, deletion and URL options. The server tests need TENANT_TEST_MSSQL_URL. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import sql from 'mssql';
import { createTenant } from '@node-tenant/tenant-core';
import { createSqlServerAdapter, createSQLServerDatabaseAdapter, parseSqlServerUrl } from '../index.js';

const URL_ = process.env['TENANT_TEST_MSSQL_URL'];

describe('connection string options', () => {
  it('ignores case and passes known options through', () => {
    const c = parseSqlServerUrl('mssql://u:p@h/db?Encrypt=False&trustservercertificate=TRUE&instanceName=X&connectionTimeout=5&poolMax=3');
    expect(c.options).toMatchObject({ encrypt: false, trustServerCertificate: true, instanceName: 'X' });
    expect(c).toMatchObject({ connectionTimeout: 5, pool: { max: 3 } });
    expect(c.port).toBeUndefined();
    expect(() => parseSqlServerUrl('mssql://u:p@h/db?encrypt=no')).toThrow(/true or false/);
  });
});

describe.skipIf(!URL_)('schema and database ownership', () => {
  const id = Date.now().toString(36);
  const apps = [`own_a_${id}`, `own_b_${id}`];
  const prefix = `t${id}_`;
  const at = (db: string) => URL_!.replace(/\/[^/?]*(\?|$)/, `/${db}$1`);
  const kit = (db: string, strategy: 'schema' | 'database', adoptExisting?: boolean) =>
    createTenant({ strategy, resolver: 'header', adapter: createSqlServerAdapter({ connection: at(db), dbPrefix: prefix, adoptExisting }) });
  let master: sql.ConnectionPool;
  const run = async (db: string, text: string) => {
    const pool = await new sql.ConnectionPool(parseSqlServerUrl(at(db))).connect();
    try {
      return (await pool.request().batch(text)).recordset;
    } finally {
      await pool.close();
    }
  };
  const drop = (db: string) =>
    master.request().query(`IF DB_ID('${db}') IS NOT NULL BEGIN ALTER DATABASE [${db}] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [${db}] END`);

  beforeAll(async () => {
    master = await new sql.ConnectionPool(parseSqlServerUrl(URL_!)).connect();
    for (const db of apps) await master.request().query(`CREATE DATABASE [${db}]`);
  }, 120_000);
  afterAll(async () => {
    for (const db of [...apps, `${prefix}acme`, `${prefix}made`]) await drop(db);
    await master.close();
  }, 120_000);

  it('a second app can not take over or drop a tenant database', async () => {
    const a = kit(apps[0]!, 'database');
    const b = kit(apps[1]!, 'database');
    const ta = await a.addTenant({ name: 'a', slug: 'acme' });
    await a.runAsTenant(ta.id, () => a.db('notes').insert({ text: 'from A' }));
    await expect(b.addTenant({ name: 'b', slug: 'acme' })).rejects.toThrow(/another tenant/);
    await expect(kit(apps[1]!, 'database', true).addTenant({ name: 'b', slug: 'acme' })).rejects.toThrow(/another tenant/);
    expect(await a.runAsTenant(ta.id, () => a.db('notes').count())).toBe(1);
    await a.deleteTenant(ta.id, { deleteData: true });
    await a.close();
    await b.close();
  }, 120_000);

  it('a database made by hand is adopted only with adoptExisting', async () => {
    await master.request().query(`CREATE DATABASE [${prefix}made]`);
    const strict = kit(apps[0]!, 'database');
    await expect(strict.addTenant({ name: 'm', slug: 'made' })).rejects.toThrow(/adoptExisting/);
    const adopting = kit(apps[0]!, 'database', true);
    const t = await adopting.addTenant({ name: 'm', slug: 'made' });
    await adopting.deleteTenant(t.id, { deleteData: true });
    await strict.close();
    await adopting.close();
  }, 120_000);

  it('a schema tenant with other objects can be deleted, and a marked schema is not adopted', async () => {
    const app = kit(apps[0]!, 'schema');
    const t = await app.addTenant({ name: 's', slug: 'sch' });
    await app.runAsTenant(t.id, () => app.db('notes').insert({ text: 'x' }));
    const s = `${prefix}sch`;
    for (const statement of [
      `CREATE FUNCTION ${s}.one() RETURNS INT WITH SCHEMABINDING AS BEGIN RETURN 1 END`,
      `CREATE TABLE ${s}.uses (n INT CHECK (n > 0), d INT DEFAULT ${s}.one())`,
      `CREATE VIEW ${s}.v WITH SCHEMABINDING AS SELECT ${s}.one() AS n`,
      `CREATE VIEW ${s}.v2 WITH SCHEMABINDING AS SELECT n FROM ${s}.v`,
      `CREATE PROCEDURE ${s}.p AS SELECT 1`,
      `CREATE SEQUENCE ${s}.sq`,
      `CREATE TYPE ${s}.ty FROM INT`,
      `CREATE SYNONYM ${s}.sy FOR ${s}.notes`,
    ]) await run(apps[0]!, statement);
    await app.deleteTenant(t.id, { deleteData: true });
    expect((await run(apps[0]!, `SELECT SCHEMA_ID('${s}') AS id`))![0]!['id']).toBeNull();

    await run(apps[0]!, `CREATE SCHEMA ${prefix}hand`);
    await expect(app.addTenant({ name: 'h', slug: 'hand' })).rejects.toThrow(/adoptExisting/);
    await app.close();
  }, 120_000);

  it('the old adapter refuses dbo', async () => {
    const legacy = createSQLServerDatabaseAdapter({ adminPool: master });
    const dbo = { id: '1', slug: 'dbo', name: 'd', strategy: 'schema', status: 'active', config: {} } as never;
    await expect(legacy.deleteTenantDatabase(dbo)).rejects.toThrow(/not a tenant/);
    await expect(legacy.createTenantDatabase(dbo)).rejects.toThrow(/not a tenant/);
  });
});
