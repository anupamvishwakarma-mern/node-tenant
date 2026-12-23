import { tenant } from './tenant.js';

const acme = await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' });
const again = await tenant.ensureTenant({ name: 'Acme Corp', slug: 'acme' });
console.log('same tenant:', again.id === acme.id);

await tenant.addTenant({ name: 'Globex Inc', slug: 'globex' });
await tenant.manager.updateTenant(acme.id, { status: 'suspended' });

const active = await tenant.listTenants({ status: 'active' });
console.log('active:', active.map((t) => t.slug));
console.log('acme is', (await tenant.getTenant('acme')).status);

await tenant.runAsTenant('globex', () => tenant.db('notes').insert({ text: 'hi' }));
const result = await tenant.deleteTenant('globex', { deleteData: true });
console.log('deleted documents:', result.deletedDocuments);
console.log(await tenant.getTenant('globex'));
