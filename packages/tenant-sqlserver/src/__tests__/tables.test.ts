/** tablePrefix and clashes with the app's own tables. Needs TENANT_TEST_MSSQL_URL. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createTenant } from '@node-tenant/tenant-core';
import { createSqlServerAdapter } from '../adapter.js';
import sql from 'mssql';
import { parseSqlServerUrl } from '../adapter.js';

const URL_ = process.env['TENANT_TEST_MSSQL_URL'];

async function run(url: string, statement: string) {
  const pool = await new sql.ConnectionPool(parseSqlServerUrl(url)).connect();
  try {
    await pool.request().batch(statement);
  } finally {
    await pool.close();
  }
}
const DROP = (db: string) => `ALTER DATABASE ${db} SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE ${db}`;

describe.skipIf(!URL_)("the app's own tables", () => {
  const db = `tables_${Date.now().toString(36)}`;
  const url = () => URL_!.replace(/\/[^/?]*(\?|$)/, `/${db}$1`);
  const adapter = (tablePrefix?: string) => createSqlServerAdapter({ connection: url(), tablePrefix });

  beforeAll(async () => {
    await run(URL_!, `CREATE DATABASE ${db}`);
    await run(url(), 'CREATE TABLE audit_logs (note VARCHAR(20))');
    await run(url(), 'CREATE TABLE users (email VARCHAR(50))');
  }, 120_000);
  afterAll(async () => {
    await run(URL_!, DROP(db));
  }, 120_000);

  it('a clashing control table gives a clear error', async () => {
    const tenant = createTenant({ adapter: adapter() });
    await expect(tenant.addTenant({ name: 'A', slug: 'acme' })).rejects.toThrow(/"audit_logs" already exists.*tablePrefix/s);
    await tenant.close();
  }, 120_000);

  it('tablePrefix keeps both, and deleteData leaves the app tables alone', async () => {
    const tenant = createTenant({ adapter: adapter('nt_') });
    const t = await tenant.addTenant({ name: 'A', slug: 'acme' });
    await tenant.runAsTenant(t.id, () => tenant.db('users').insert({ name: 'R' }));
    expect(await tenant.runAsTenant(t.id, () => tenant.db('users').count())).toBe(1);
    expect((await tenant.deleteTenant(t.id, { deleteData: true })).deletedDocuments).toBe(1);
    await tenant.close();
    await run(url(), 'SELECT note FROM audit_logs');
    await run(url(), 'SELECT seq, id, tenant_id, data FROM nt_users');
  }, 120_000);

  it('an unsafe tablePrefix is refused', () => {
    expect(() => adapter('x";--')).toThrow(/tablePrefix/);
  });
});
