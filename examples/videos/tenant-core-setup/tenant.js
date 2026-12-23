import { createTenant } from '@node-tenant/tenant-core';
import { createMemoryAdapter } from '@node-tenant/tenant-core/testing';

// Demo: everything in memory. Your app: createMongoAdapter(), createPostgresAdapter(), ...
export const tenant = createTenant({
  adapter: createMemoryAdapter(),
  strategy: 'tenantId',   // 'tenantId' | 'schema' | 'database'
  resolver: 'subdomain',  // 'subdomain' | 'domain' | 'path' | 'header'
});
