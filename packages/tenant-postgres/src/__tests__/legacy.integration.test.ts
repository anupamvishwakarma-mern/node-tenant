/** Needs TENANT_TEST_PG_URL. The older createPostgresDatabaseAdapter(): a tenant must not leak into the shared pool. */
import { describe, it, expect, afterAll, beforeAll } from 'vitest';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { createTenant, type Tenant } from '@node-tenant/tenant-core';
import { createPostgresAdapter, createPostgresDatabaseAdapter } from '../index.js';

const URL_ENV = process.env['TENANT_TEST_PG_URL'];

describe.skipIf(!URL_ENV)('PostgreSQL: names, rights and the older adapter', () => {
  const name = `legacy_${Date.now().toString(36)}`;
  const role = `${name}_app`;
  const password = randomUUID(); // servers such as the one in CI refuse a login without a password
  const url = (user?: string) => {
    const u = new URL(URL_ENV!);
    u.pathname = `/${name}`;
    if (user) {
      u.username = user;
      u.password = password;
    }
    return u.toString();
  };
  const t = (slug: string, strategy: Tenant['strategy']) => ({ id: slug, slug, name: slug, strategy, status: 'active', config: {} }) as Tenant;
  let admin: pg.Client;
  let pool: pg.Pool;
  beforeAll(async () => {
    admin = new pg.Client({ connectionString: URL_ENV });
    await admin.connect();
    await admin.query(`CREATE DATABASE ${name}`);
    pool = new pg.Pool({ connectionString: url(), max: 1 });
    // pool.end() does not wait until the server closed the connection, so DROP … WITH (FORCE) can still hit it.
    pool.on('error', () => undefined);
    await pool.query(`CREATE TABLE users (n text); INSERT INTO users VALUES ('app-row')`);
  }, 30_000);
  afterAll(async () => {
    await pool.end();
    await admin.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
    await admin.query(`DROP DATABASE IF EXISTS tenant_${name}`);
    await admin.query(`DROP ROLE IF EXISTS ${role}`);
    await admin.end();
  }, 30_000);

  it('seedTenant() and switchTenant() leave no search_path behind', async () => {
    const legacy = createPostgresDatabaseAdapter({ adminPool: pool });
    const one = t(`${name}_s`, 'schema');
    await legacy.createTenantDatabase(one);
    await legacy.seedTenant(one, async (c) => { await (c as pg.PoolClient).query(`CREATE TABLE users (n text); INSERT INTO users VALUES ('SECRET')`); });
    expect((await pool.query('SELECT n FROM users')).rows).toEqual([{ n: 'app-row' }]);
    const client = (await legacy.switchTenant(one)) as pg.PoolClient;
    expect((await client.query('SELECT n FROM users')).rows).toEqual([{ n: 'SECRET' }]);
    client.release();
    expect((await pool.query('SELECT n FROM users')).rows).toEqual([{ n: 'app-row' }]);
  }, 30_000);

  it('a database tenant never runs on the main database, and creating it can be repeated', async () => {
    const legacy = createPostgresDatabaseAdapter({ adminPool: pool });
    const one = t(name, 'database');
    await expect(legacy.seedTenant(one, async () => undefined)).rejects.toThrow(/needs getTenantPool/);
    await legacy.createTenantDatabase(one);
    await legacy.createTenantDatabase(one);
    await legacy.deleteTenantDatabase(one);
  }, 30_000);

  it('refuses a tenant whose database or schema is the main one', async () => {
    const [, prefix, slug] = /^(legacy_)(.*)$/.exec(name)!;
    const tenant = createTenant({ strategy: 'database', adapter: createPostgresAdapter({ connection: url(), dbPrefix: prefix }) });
    await expect(tenant.addTenant({ name: 'x', slug: slug! })).rejects.toThrow(/not a tenant's/);
    await tenant.close();
    const bare = createTenant({ strategy: 'schema', adapter: createPostgresAdapter({ connection: url(), dbPrefix: '' }) });
    await expect(bare.addTenant({ name: 'x', slug: 'public' })).rejects.toThrow(/not a tenant's/);
    expect(await bare.listTenants()).toEqual([]);
    await bare.close();
  }, 30_000);

  it('ensureTenant() on an existing tenant needs no CREATE right', async () => {
    const owner = createTenant({ strategy: 'schema', adapter: createPostgresAdapter({ connection: url() }) });
    const one = await owner.ensureTenant({ name: 'x', slug: 'rights' });
    await owner.close();
    await admin.query(`CREATE ROLE ${role} LOGIN PASSWORD '${password}'`);
    await pool.query(`GRANT SELECT ON ALL TABLES IN SCHEMA public TO ${role}; GRANT CREATE ON SCHEMA public TO ${role}`);
    const adapter = createPostgresAdapter({ connection: url(role) });
    await adapter.provision(one);
    await adapter.close();
    await pool.query(`REVOKE ALL ON ALL TABLES IN SCHEMA public FROM ${role}; REVOKE ALL ON SCHEMA public FROM ${role}`);
  }, 30_000);
});
