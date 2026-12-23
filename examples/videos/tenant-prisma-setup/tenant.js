// tenant.js — your whole multi-tenant setup
import { createTenant } from '@node-tenant/tenant-core';
import { createPrismaStorage } from '@node-tenant/tenant-storage-prisma';
import { prisma } from './db.js';

export const tenant = createTenant({
  strategy: 'tenantId',                 // one database, a tenantId on every row
  resolver: 'subdomain',                // acme.localhost → tenant "acme"
  storage: createPrismaStorage(prisma), // the tenant list lives in the "tenants" table
});
