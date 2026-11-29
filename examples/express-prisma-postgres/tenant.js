// tenant.js — yahi aapka poora multi-tenant setup hai
import { createTenant } from '@node-tenant/tenant-core';
import { createPrismaStorage } from '@node-tenant/tenant-storage-prisma';
import { prisma } from './db.js';

export const tenant = createTenant({
  strategy: 'tenantId',                 // ek database, har row me tenantId
  resolver: 'subdomain',                // acme.localhost → tenant "acme"
  storage: createPrismaStorage(prisma), // tenants ki list "tenants" table me
});
