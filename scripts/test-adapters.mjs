#!/usr/bin/env node
// Runs the shared TenantDBAdapter contract suite for every database adapter, plus the
// "switching databases" test, against real databases.
//
// Defaults point at docker-compose.test.yml (non-default ports). Override with env vars.
//   docker compose -f docker-compose.test.yml up -d --wait
//   pnpm test:adapters
import { spawnSync } from 'node:child_process';

const env = {
  ...process.env,
  TENANT_TEST_MONGO_URI: process.env.TENANT_TEST_MONGO_URI ?? 'mongodb://127.0.0.1:57017',
  TENANT_TEST_PG_URL: process.env.TENANT_TEST_PG_URL ?? 'postgres://tenant:tenant_test_pw@127.0.0.1:55432/tenant_test',
  TENANT_TEST_MYSQL_URL: process.env.TENANT_TEST_MYSQL_URL ?? 'mysql://root:tenant_test_pw@127.0.0.1:53306/tenant_test',
  TENANT_TEST_MSSQL_URL: process.env.TENANT_TEST_MSSQL_URL ?? 'mssql://sa:Tenant_test_pw1!@127.0.0.1:51433/master?encrypt=false',
};

const targets = [
  '@node-tenant/tenant-core',
  '@node-tenant/tenant-mongodb',
  '@node-tenant/tenant-postgres',
  '@node-tenant/tenant-mysql',
  '@node-tenant/tenant-sqlserver',
  '@node-tenant/tenant-prisma',
  '@node-tenant/tenant-storage-prisma',
  '@node-tenant/ai',
  'example-express-any-database',
];

let failed = 0;
for (const t of targets) {
  console.log(`\n▶ ${t}`);
  const r = spawnSync('pnpm', ['--filter', t, 'test'], { env, stdio: 'inherit', shell: process.platform === 'win32' });
  if (r.status !== 0) failed++;
}
console.log(failed ? `\n${failed} target(s) FAILED` : `\nAll ${targets.length} adapter targets passed`);
process.exit(failed ? 1 : 0);
