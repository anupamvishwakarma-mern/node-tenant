import { isValidTenantSlug } from '@node-tenant/tenant-core';
import { tenant } from './tenant.js';

console.log(isValidTenantSlug('acme_corp'));
console.log(isValidTenantSlug('acme-corp'));
console.log(isValidTenantSlug('acme; DROP DATABASE'));

try {
  await tenant.addTenant({ name: 'Bad Corp', slug: 'Bad Corp' });
} catch (err) {
  console.log(err.name);
}
