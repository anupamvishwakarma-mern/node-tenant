// tenant.js — yahi aapka poora multi-tenant setup hai
import { createTenant } from '@node-tenant/tenant-core';
import { mongooseStorage } from '@node-tenant/tenant-storage-mongodb';

export const tenant = createTenant({
  strategy: 'tenantId',       // 'tenantId' | 'schema' | 'database'
  resolver: 'subdomain',      // 'subdomain' | 'domain' | 'path' | 'header'
  storage: mongooseStorage(), // where tenant records are saved
});
