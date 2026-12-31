/** tablePrefix and clashes with the app's own tables. Needs TENANT_TEST_PG_URL. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createTenant } from '@node-tenant/tenant-core';
import { createPostgresAdapter } from '../adapter.js';
import { Client } from 'pg';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const emptyFolder = () => mkdtemp(join(tmpdir(), 'empty-'));

const URL_ = process.env['TENANT_TEST_PG_URL'];

async function run(connectionString: string, statement: string) {
  const c = new Client({ connectionString });
  await c.connect();
  try {
    await c.query(statement);
  } finally {
    await c.end();
  }
}
const DROP = (db: string) => `DROP DATABASE IF EXISTS ${db} WITH (FORCE)`;

describe.skipIf(!URL_)("the app's own tables", () => {
  const db = `tables_${Date.now().toString(36)}`;
  const url = () => URL_!.replace(/\/[^/?]*(\?|$)/, `/${db}$1`);
  const adapter = (tablePrefix?: string) => createPostgresAdapter({ connection: url(), tablePrefix });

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

  it('a migration and its record are saved together', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'mig-'));
    await writeFile(join(dir, '001.sql'), 'CREATE TABLE once (id INT)');
    const tenant = createTenant({ adapter: adapter('m_'), strategy: 'schema' });
    const t = await tenant.addTenant({ name: 'M', slug: 'mig' });
    // make writing the record fail
    await tenant.migrate(t.id, await emptyFolder());
    await run(url(), 'ALTER TABLE tenant_mig._tenant_migrations ADD CONSTRAINT no_rows CHECK (false)');
    await expect(tenant.migrate(t.id, dir)).rejects.toThrow(/no_rows/);
    await expect(run(url(), 'SELECT * FROM tenant_mig.once')).rejects.toThrow(/does not exist/);
    await run(url(), 'ALTER TABLE tenant_mig._tenant_migrations DROP CONSTRAINT no_rows');
    await tenant.migrate(t.id, dir);
    // can't run in a transaction: still works
    await writeFile(join(dir, '002.sql'), 'CREATE INDEX CONCURRENTLY once_idx ON once (id)');
    await writeFile(join(dir, '003.sql'), "SELECT pg_catalog.set_config('search_path', '', false); CREATE TABLE tenant_mig.dumped (id INT)");
    await tenant.migrate(t.id, dir);
    await tenant.migrate(t.id, dir);
    await run(url(), 'SELECT * FROM tenant_mig.dumped');
    await tenant.close();
    await rm(dir, { recursive: true, force: true });
  }, 120_000);

  it('an unsafe tablePrefix is refused', () => {
    expect(() => adapter('x";--')).toThrow(/tablePrefix/);
  });
});
