/**
 * Shared TenantDBAdapter contract suite against a REAL PostgreSQL.
 * Skipped unless TENANT_TEST_PG_URL is set, e.g. (docker-compose.test.yml):
 *   TENANT_TEST_PG_URL=postgres://tenant:tenant_test_pw@127.0.0.1:55432/tenant_test
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { defineAdapterContractTests } from '@node-tenant/tenant-core/testing';
import { createPostgresAdapter } from '../index.js';

const URL_ = process.env['TENANT_TEST_PG_URL'];
const migrationsFolder = fileURLToPath(new URL('../../test/migrations', import.meta.url));

// Each run gets its OWN database, so the tenant list holds only this run's tenants.
const RUN_DB = `contract_${process.pid}`;
const runUrl = () => {
  const u = new URL(URL_!);
  u.pathname = `/${RUN_DB}`;
  return u.toString();
};
const admin = async <T>(fn: (c: pg.Client) => Promise<T>) => {
  const c = new pg.Client({ connectionString: URL_! });
  await c.connect();
  try { return await fn(c); } finally { await c.end(); }
};
beforeAll(async () => {
  if (URL_) await admin((c) => c.query(`CREATE DATABASE "${RUN_DB}"`));
});
afterAll(async () => {
  if (URL_) await admin((c) => c.query(`DROP DATABASE IF EXISTS "${RUN_DB}" WITH (FORCE)`));
});

defineAdapterContractTests(
  { describe, it, expect, beforeAll, afterAll },
  {
    name: 'postgres',
    skip: !URL_,
    migrationsFolder,
    createAdapter: ({ dbPrefix }) => createPostgresAdapter({ connection: runUrl(), dbPrefix }),
    async verifyMigration(_adapter, tenant, { dbPrefix }) {
      const name = `${dbPrefix}${tenant.slug}`;
      const url = new URL(runUrl());
      if (tenant.strategy === 'database') url.pathname = `/${name}`;
      const client = new pg.Client({ connectionString: url.toString() });
      await client.connect();
      try {
        const rel = tenant.strategy === 'schema' ? `${name}.contract_notes` : 'public.contract_notes';
        const r = await client.query('SELECT to_regclass($1) AS t', [rel]);
        return r.rows[0]?.t != null;
      } finally {
        await client.end();
      }
    },
  },
);
