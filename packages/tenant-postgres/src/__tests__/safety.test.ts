import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import pg from 'pg';
import { createTenant, TenantContextManager } from '@node-tenant/tenant-core';
import { createPostgresAdapter, createPostgresDatabaseAdapter } from '../index.js';
import { splitOptions } from '../adapter.js';

describe('connection string options', () => {
  it('takes options= out, wherever it is', () => {
    expect(splitOptions('postgres://h/db?options=-c%20statement_timeout%3D5000&sslmode=require')).toEqual({
      connectionString: 'postgres://h/db?sslmode=require',
      options: '-c statement_timeout=5000',
    });
    expect(splitOptions('postgres://h/db?a=1&options=-c+x%3D1')).toEqual({ connectionString: 'postgres://h/db?a=1', options: '-c x=1' });
  });

  it('the old adapter refuses shared schemas', async () => {
    const old = createPostgresDatabaseAdapter({ adminPool: {} as never });
    for (const slug of ['public', 'pg_catalog']) {
      await expect(old.deleteTenantDatabase({ slug, strategy: 'schema' } as never)).rejects.toThrow(/not a tenant/);
    }
  });
});

const URL_ = process.env['TENANT_TEST_PG_URL'];
const DB = `safety_${process.pid}`;
const url = () => {
  const u = new URL(URL_!);
  u.pathname = `/${DB}`;
  return u.toString();
};
const admin = async (sql: string, connectionString = URL_!) => {
  const c = new pg.Client({ connectionString });
  await c.connect();
  try {
    return (await c.query(sql)).rows;
  } finally {
    await c.end();
  }
};

describe.skipIf(!URL_)('real PostgreSQL', { timeout: 60_000 }, () => {
  beforeAll(async () => {
    await admin(`CREATE DATABASE "${DB}"`);
  });
  afterAll(async () => {
    await admin(`DROP DATABASE IF EXISTS "${DB}" WITH (FORCE)`);
  });

  const make = (connection: string, extra = {}) => {
    const adapter = createPostgresAdapter({ connection, ...extra });
    return { adapter, tenant: createTenant({ strategy: 'schema', resolver: 'header', adapter }) };
  };

  it('keeps search_path when the connection string has ?options=', async () => {
    const { adapter, tenant } = make(`${url()}?options=-c%20statement_timeout%3D5000`);
    const a = await tenant.addTenant({ name: 'A', slug: 'opts' });
    const pool = (await adapter.switchTo(a)) as pg.Pool;
    const row = (await pool.query("SELECT current_schema() AS s, current_setting('statement_timeout') AS t")).rows[0];
    expect(row).toEqual({ s: 'tenant_opts', t: '5s' });
    await adapter.close?.();
  });

  it('refuses a connection that did not land in the tenant schema', async () => {
    const { adapter, tenant } = make(url());
    const a = await tenant.addTenant({ name: 'B', slug: 'gone' });
    await admin('DROP SCHEMA tenant_gone CASCADE', url()); // current_schema() is then not the tenant's
    const pool = (await adapter.switchTo(a)) as pg.Pool;
    await expect(pool.query('SELECT 1')).rejects.toThrow(/not in schema/);
    await adapter.close?.();
  });

  it('never adopts or drops a schema it did not make', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await admin('CREATE SCHEMA tenant_reports; CREATE TABLE tenant_reports.keep (x int)', url());
    const one = make(url());
    await expect(one.tenant.addTenant({ name: 'R', slug: 'reports' })).rejects.toThrow(/already exists/);
    expect(await one.tenant.storage.getTenantBySlug('reports')).toBeNull();

    // a second app (its own tenant list) can't take the first app's tenant
    await one.tenant.addTenant({ name: 'Acme', slug: 'acme' });
    await admin(`CREATE DATABASE "${DB}_b"`);
    const second = new URL(url());
    second.pathname = `/${DB}_b`;
    await admin('CREATE SCHEMA tenant_acme', second.toString());
    await admin("COMMENT ON SCHEMA tenant_acme IS 'node-tenant:someone-else'", second.toString());
    const two = make(second.toString(), { adoptExisting: true });
    await expect(two.tenant.addTenant({ name: 'Acme', slug: 'acme' })).rejects.toThrow(/another tenant/);
    await two.adapter.close?.();
    await admin(`DROP DATABASE "${DB}_b" WITH (FORCE)`);

    expect(await admin("SELECT 1 FROM information_schema.tables WHERE table_schema = 'tenant_reports'", url())).toHaveLength(1);
    await one.adapter.close?.();
  });

  it('refuses delete() without a filter, two sort fields, skip and a NaN limit', async () => {
    const { adapter, tenant } = make(url());
    const a = await tenant.addTenant({ name: 'C', slug: 'api' });
    await TenantContextManager.run({ id: a.id, slug: a.slug, strategy: a.strategy, config: {} }, async () => {
      const items = adapter.collection('items', () => TenantContextManager.currentOrThrow());
      await items.insert({ n: 1 });
      await expect(items.delete(undefined as never)).rejects.toThrow(/needs a filter/);
      await expect(items.find({}, { sort: { n: 1, m: 1 } })).rejects.toThrow(/one field/);
      await expect(items.find({}, { skip: 1 } as never)).rejects.toThrow(/skip/);
      await expect(items.find({}, { limit: NaN })).rejects.toThrow(/limit/);
      expect(await items.delete({})).toBe(1);
    });
    await adapter.close?.();
  });
});
