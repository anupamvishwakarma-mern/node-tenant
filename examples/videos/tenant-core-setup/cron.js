import { tenantCacheKey } from '@node-tenant/tenant-core';
import { tenant } from './tenant.js';

await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' });
await tenant.addTenant({ name: 'Globex Inc', slug: 'globex' });

// A nightly job: no request, so pick the tenant yourself
for (const t of await tenant.listTenants({ status: 'active' })) {
  await tenant.runAsTenant(t.slug, async () => {
    await tenant.db('reports').insert({ day: 'monday' });
    console.log(tenant.current().slug, '→', tenantCacheKey('report', 'monday'));
  });
}
