// Docs harness: same API as examples/express-prisma-postgres/tenant.js, but with in-memory storage
// and fixed ids (id-<slug>) so tenants are the same in every snippet process. Tenants acme + globex exist.
import { createTenant } from '@node-tenant/tenant-core';

const tenants = new Map();
const notUsed = async () => { throw new Error('not used in docs harness'); };
const storage = {
  async createTenant(data) { const t = { id: `id-${data.slug}`, ...data }; tenants.set(t.id, t); return t; },
  async getTenant(id) { return tenants.get(id) ?? null; },
  async getTenantBySlug(slug) { return [...tenants.values()].find((t) => t.slug === slug) ?? null; },
  async updateTenant(id, data) { const t = { ...tenants.get(id), ...data }; tenants.set(id, t); return t; },
  async deleteTenant(id) { tenants.delete(id); },
  async listTenants() { return [...tenants.values()]; },
  createOrganization: notUsed, getOrganization: notUsed, updateOrganization: notUsed,
  deleteOrganization: notUsed, listOrganizations: notUsed,
  createDomain: notUsed, getDomainByHost: async () => null, deleteDomain: notUsed,
  createRelationship: notUsed, getRelationships: notUsed, deleteRelationship: notUsed,
  createResourceShare: notUsed, getResourceShares: async () => [], deleteResourceShare: notUsed,
  async createAuditLog(data) { return { id: 'log', createdAt: new Date(), ...data }; },
  listAuditLogs: async () => [],
};

export const tenant = createTenant({ strategy: 'tenantId', resolver: 'subdomain', storage });
await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' });
await tenant.addTenant({ name: 'Globex Inc', slug: 'globex' });
