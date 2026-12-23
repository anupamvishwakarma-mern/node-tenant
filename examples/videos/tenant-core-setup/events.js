import { tenant } from './tenant.js';

tenant.manager.on('tenant.created', (t) => console.log('event: created', t.slug));
tenant.manager.on('tenant.updated', (t) => console.log('event: updated', t.slug, t.status));

tenant.manager.use({
  name: 'welcome-email',
  onTenantCreate: (t) => console.log('plugin: send a welcome email to', t.slug),
});

const acme = await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' });
await tenant.manager.updateTenant(acme.id, { status: 'suspended' });

const logs = await tenant.storage.listAuditLogs(acme.id);
console.log('audit:', logs.map((l) => l.action));
