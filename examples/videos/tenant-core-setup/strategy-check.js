import { createTenant } from '@node-tenant/tenant-core';
import { createMemoryAdapter } from '@node-tenant/tenant-core/testing';

// Pretend we are on MySQL: it has no schemas
const mysqlLike = createMemoryAdapter({ displayName: 'MySQL', capabilities: { schema: false } });

try {
  createTenant({ adapter: mysqlLike, strategy: 'schema' });
} catch (err) {
  console.log(err.message);
}
