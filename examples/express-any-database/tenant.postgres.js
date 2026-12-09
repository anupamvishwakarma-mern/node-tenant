// tenant.js — your whole multi-tenant setup
import { createTenant } from '@node-tenant/tenant-core';
import { createPostgresAdapter } from '@node-tenant/tenant-postgres';

export const tenant = createTenant({
  strategy: 'tenantId',
  resolver: 'subdomain',
  adapter: createPostgresAdapter({ connection: process.env.DATABASE_URL ?? 'postgres://localhost:5432/myapp' }),
});
