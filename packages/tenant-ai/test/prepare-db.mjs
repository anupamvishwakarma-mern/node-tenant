#!/usr/bin/env node
// pretest: generate every Prisma test client (no database needed) and push the schema to each
// database whose env var is set. SQLite always runs.
import { execSync } from 'node:child_process';
import { aiTestUrls } from './db-urls.mjs';

const run = (cmd, env = {}) => execSync(cmd, { stdio: 'inherit', env: { ...process.env, ...env } });
const placeholder = { TENANT_AI_PG_URL: 'postgresql://x@localhost/x', TENANT_AI_MYSQL_URL: 'mysql://x@localhost/x', TENANT_AI_MSSQL_URL: 'sqlserver://localhost;database=x' };

run('npx prisma generate --schema test/schema.prisma');
for (const k of ['pg', 'mysql', 'mssql']) run(`npx prisma generate --schema test/schema.${k}.prisma`, placeholder);
run('npx prisma db push --schema test/schema.prisma --force-reset --skip-generate');

const urls = aiTestUrls();
const envName = { pg: 'TENANT_AI_PG_URL', mysql: 'TENANT_AI_MYSQL_URL', mssql: 'TENANT_AI_MSSQL_URL' };
for (const [k, url] of Object.entries(urls)) {
  console.log(`tenant-ai: pushing test schema to ${k}`);
  run(`npx prisma db push --schema test/schema.${k}.prisma --force-reset --skip-generate --accept-data-loss`, { [envName[k]]: url });
}
