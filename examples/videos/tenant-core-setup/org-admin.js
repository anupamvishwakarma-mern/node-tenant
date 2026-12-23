import { createTenant } from '@node-tenant/tenant-core';
import { createMemoryAdapter } from '@node-tenant/tenant-core/testing';

const tenant = createTenant({
  adapter: createMemoryAdapter(),
  orgAccess: {
    getRole: (userId, orgId) => (userId === 'neha' ? 'orgAdmin' : null), // your app decides
    secret: process.env.SWITCH_SECRET,
  },
});

const org = await tenant.manager.createOrganization({ name: 'Acme Group', slug: 'acme_group' });
await tenant.addTenant({ name: 'Acme India', slug: 'acme_in', organizationId: org.id });
await tenant.addTenant({ name: 'Acme USA', slug: 'acme_us', organizationId: org.id });
await tenant.addTenant({ name: 'Globex Inc', slug: 'globex' });

console.log((await tenant.listMyTenants('neha')).map((t) => t.slug));
const sw = await tenant.switchTenant('neha', 'acme_us');
console.log('neha →', sw.tenant.slug);

for (const [user, slug] of [['neha', 'globex'], ['ravi', 'acme_us']]) {
  try {
    await tenant.switchTenant(user, slug);
  } catch (err) {
    console.log(user, '→', slug, err.status, err.reason);
  }
}
