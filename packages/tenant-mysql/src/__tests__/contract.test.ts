/**
 * Shared TenantDBAdapter contract suite against a REAL MySQL.
 * Skipped unless TENANT_TEST_MYSQL_URL is set, e.g. (docker-compose.test.yml):
 *   TENANT_TEST_MYSQL_URL=mysql://root:tenant_test_pw@127.0.0.1:53306/tenant_test
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import { defineAdapterContractTests } from '@node-tenant/tenant-core/testing';
import { createMysqlAdapter } from '../index.js';

const URL_ = process.env['TENANT_TEST_MYSQL_URL'];
const migrationsFolder = fileURLToPath(new URL('../../test/migrations', import.meta.url));

// Each run gets its OWN database, so the tenant list holds only this run's tenants.
const RUN_DB = `contract_${process.pid}`;
const runUrl = () => {
  const u = new URL(URL_!);
  u.pathname = `/${RUN_DB}`;
  return u.toString();
};
const admin = async (sqlText: string) => {
  const c = await mysql.createConnection({ uri: URL_! });
  try { await c.query(sqlText); } finally { await c.end(); }
};
beforeAll(async () => {
  if (URL_) await admin(`CREATE DATABASE \`${RUN_DB}\``);
});
afterAll(async () => {
  if (URL_) await admin(`DROP DATABASE IF EXISTS \`${RUN_DB}\``);
});

defineAdapterContractTests(
  { describe, it, expect, beforeAll, afterAll },
  {
    name: 'mysql',
    skip: !URL_,
    migrationsFolder,
    createAdapter: ({ dbPrefix }) => createMysqlAdapter({ connection: runUrl(), dbPrefix }),
    async verifyMigration(_adapter, tenant, { dbPrefix }) {
      const conn = await mysql.createConnection({ uri: runUrl() });
      try {
        const schema = tenant.strategy === 'database' ? `${dbPrefix}${tenant.slug}` : null;
        const [rows] = await conn.query(
          "SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = COALESCE(?, DATABASE()) AND table_name = 'contract_notes'",
          [schema],
        );
        return Number((rows as Array<{ n: number }>)[0]?.n) === 1;
      } finally {
        await conn.end();
      }
    },
  },
);
