import { randomUUID } from 'node:crypto';
import type { StorageAdapter, Tenant } from '@node-tenant/tenant-core';

/** Tiny tenant-only storage for tests. */
export function createInMemoryStorageForTests(): StorageAdapter {
  const tenants = new Map<string, Tenant>();
  const notUsed = async (): Promise<never> => { throw new Error('not used'); };
  return {
    async createTenant(data) { const t = { id: randomUUID(), ...data }; tenants.set(t.id, t); return t; },
    async getTenant(id) { return tenants.get(id) ?? null; },
    async getTenantBySlug(slug) { return [...tenants.values()].find((t) => t.slug === slug) ?? null; },
    updateTenant: notUsed, deleteTenant: notUsed, listTenants: async () => [...tenants.values()],
    createOrganization: notUsed, getOrganization: notUsed, updateOrganization: notUsed,
    deleteOrganization: notUsed, listOrganizations: notUsed,
    createDomain: notUsed, getDomainByHost: notUsed, deleteDomain: notUsed,
    createRelationship: notUsed, getRelationships: notUsed, deleteRelationship: notUsed,
    createResourceShare: notUsed, getResourceShares: notUsed, deleteResourceShare: notUsed,
    async createAuditLog(data) { return { id: randomUUID(), createdAt: new Date(), ...data }; },
    listAuditLogs: async () => [],
  };
}
