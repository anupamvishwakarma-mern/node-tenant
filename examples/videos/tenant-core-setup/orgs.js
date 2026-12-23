import { tenant } from './tenant.js';

const org = await tenant.manager.createOrganization({ name: 'Acme Group', slug: 'acme_group' });
await tenant.addTenant({ name: 'Acme India', slug: 'acme_in', organizationId: org.id });
await tenant.addTenant({ name: 'Acme USA', slug: 'acme_us', organizationId: org.id });

const sites = await tenant.manager.getTenantsForOrg(org.id);
console.log(sites.map((t) => t.slug));

try {
  await tenant.manager.deleteOrganization(org.id);
} catch (err) {
  console.log(err.name);
}
