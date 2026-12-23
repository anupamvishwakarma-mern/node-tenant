// tenant.js — your whole multi-tenant setup
import { createTenant } from '@node-tenant/tenant-core';
import { mongooseStorage } from '@node-tenant/tenant-storage-mongodb';

export const tenant = createTenant({
  strategy: 'tenantId',       // one shared database
  resolver: 'subdomain',      // acme.myapp.com → tenant "acme"
  storage: mongooseStorage(), // where tenant records are saved
});
