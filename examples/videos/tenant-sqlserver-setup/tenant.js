// tenant.js — your whole multi-tenant setup
import { createTenant } from '@node-tenant/tenant-core';
import { createSqlServerAdapter } from '@node-tenant/tenant-sqlserver';

export const adapter = createSqlServerAdapter({
  connection: process.env.DATABASE_URL,
  migrationsFolder: './migrations', // .sql files, run once per tenant
});

export const tenant = createTenant({
  strategy: 'tenantId',  // one database, a tenant_id on every row
  resolver: 'subdomain', // acme.myapp.com → tenant "acme"
  adapter,
});
