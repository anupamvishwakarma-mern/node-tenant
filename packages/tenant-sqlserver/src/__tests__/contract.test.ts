/**
 * Shared TenantDBAdapter contract suite against a REAL SQL Server.
 * Skipped unless TENANT_TEST_MSSQL_URL is set, e.g. (docker-compose.test.yml):
 *   TENANT_TEST_MSSQL_URL=mssql://sa:Tenant_test_pw1!@127.0.0.1:51433/master?encrypt=false
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { fileURLToPath } from 'node:url';
import sql from 'mssql';
import { defineAdapterContractTests } from '@node-tenant/tenant-core/testing';
import { createSqlServerAdapter, parseSqlServerUrl } from '../index.js';

const URL_ = process.env['TENANT_TEST_MSSQL_URL'];
const DB = 'tenant_contract';
const migrationsFolder = fileURLToPath(new URL('../../test/migrations', import.meta.url));
const dbUrl = () => URL_!.replace(/\/[^/?]*(\?|$)/, `/${DB}$1`);

beforeAll(async () => {
  if (!URL_) return;
  const pool = await new sql.ConnectionPool(parseSqlServerUrl(URL_)).connect();
  await pool.request().query(`IF DB_ID(N'${DB}') IS NULL CREATE DATABASE [${DB}]`);
  await pool.close();
}, 60_000);

defineAdapterContractTests(
  { describe, it, expect, beforeAll, afterAll },
  {
    name: 'sqlserver',
    skip: !URL_,
    migrationsFolder,
    timeout: 60_000,
    createAdapter: ({ dbPrefix }) => createSqlServerAdapter({ connection: dbUrl(), dbPrefix }),
    async verifyMigration(_adapter, tenant, { dbPrefix }) {
      const name = `${dbPrefix}${tenant.slug}`;
      const url = tenant.strategy === 'database' ? URL_!.replace(/\/[^/?]*(\?|$)/, `/${name}$1`) : dbUrl();
      const pool = await new sql.ConnectionPool(parseSqlServerUrl(url)).connect();
      try {
        const obj = tenant.strategy === 'schema' ? `${name}.contract_notes` : 'dbo.contract_notes';
        const r = await pool.request().input('o', obj).query("SELECT OBJECT_ID(@o, N'U') AS id");
        return r.recordset[0]?.id != null;
      } finally {
        await pool.close();
      }
    },
  },
);
