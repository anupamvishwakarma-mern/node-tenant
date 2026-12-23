import { tenant } from './tenant.js';

const acme = await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' });
const globex = await tenant.addTenant({ name: 'Globex Inc', slug: 'globex' });
const m = tenant.manager;

await m.createRelationship(acme.id, globex.id, 'partner');

await m.shareResource({
  resourceType: 'report', resourceId: 'q3',
  ownerTenantId: acme.id, targetTenantId: globex.id,
  permission: 'read',
  expiresAt: new Date(Date.now() + 7 * 24 * 3600 * 1000),
});

const ask = (required) => m.canAccessResource({
  resourceType: 'report', resourceId: 'q3', tenantId: globex.id, required,
});
console.log('globex can read: ', await ask('read'));
console.log('globex can write:', await ask('write'));
