import type { StorageAdapter } from './types.js';

const isText = (v: unknown): v is string => typeof v === 'string' && v !== '';
const isPlain = (v: unknown) => ['string', 'number', 'boolean'].includes(typeof v) || v instanceof Date;

/**
 * Wraps a storage so that an id, slug or filter value that is not a non-empty string can never reach the
 * database. A JSON body such as `{ "$ne": null }` would otherwise match some other tenant, and an empty
 * value would match every tenant. Reads then find nothing; writes throw.
 */
export function guardStorage<T extends StorageAdapter>(storage: T): T {
  const need = (v: unknown, name: string): void => {
    if (!isText(v)) throw new Error(`[tenant-core] ${name} must be a non-empty string.`);
  };
  /** listTenants() filter: plain values only. An empty value finds nothing instead of everything. */
  const matchesNothing = (filter: object): boolean =>
    Object.entries(filter).some(([key, value]) => {
      if (value === undefined || value === null || value === '') return true;
      if (key.startsWith('$') || !isPlain(value)) throw new Error(`[tenant-core] Filter "${key}" must be a plain value.`);
      return false;
    });

  const guarded: StorageAdapter = {
    createTenant: async (data) => {
      const { id: _id, _id: _mongoId, ...rest } = data as typeof data & { id?: unknown; _id?: unknown };
      return storage.createTenant(rest);
    },
    getTenant: async (id) => (isText(id) ? storage.getTenant(id) : null),
    getTenantBySlug: async (slug) => (isText(slug) ? storage.getTenantBySlug(slug) : null),
    updateTenant: async (id, data) => (need(id, 'tenantId'), storage.updateTenant(id, data)),
    deleteTenant: async (id) => (need(id, 'tenantId'), storage.deleteTenant(id)),
    listTenants: async (filter) => (filter && matchesNothing(filter) ? [] : storage.listTenants(filter)),

    createOrganization: async (data) => storage.createOrganization(data),
    getOrganization: async (id) => (isText(id) ? storage.getOrganization(id) : null),
    updateOrganization: async (id, data) => (need(id, 'organizationId'), storage.updateOrganization(id, data)),
    deleteOrganization: async (id) => (need(id, 'organizationId'), storage.deleteOrganization(id)),
    listOrganizations: async () => storage.listOrganizations(),

    createDomain: async (data) => (need(data.tenantId, 'tenantId'), need(data.domain, 'domain'), storage.createDomain(data)),
    getDomainByHost: async (host) => (isText(host) ? storage.getDomainByHost(host) : null),
    deleteDomain: async (id) => (need(id, 'domainId'), storage.deleteDomain(id)),

    createRelationship: async (data) => (
      need(data.sourceTenantId, 'sourceTenantId'), need(data.targetTenantId, 'targetTenantId'), storage.createRelationship(data)
    ),
    getRelationships: async (id) => (isText(id) ? storage.getRelationships(id) : []),
    deleteRelationship: async (id) => (need(id, 'relationshipId'), storage.deleteRelationship(id)),

    createResourceShare: async (data) => {
      for (const key of ['resourceType', 'resourceId', 'ownerTenantId', 'targetTenantId'] as const) need(data[key], key);
      return storage.createResourceShare(data);
    },
    getResourceShares: async (filter) => (Object.values(filter).every(isText) ? storage.getResourceShares(filter) : []),
    deleteResourceShare: async (id) => (need(id, 'shareId'), storage.deleteResourceShare(id)),

    createAuditLog: async (data) => (need(data.tenantId, 'tenantId'), storage.createAuditLog(data)),
    listAuditLogs: async (id, limit) => (!isText(id) || limit === 0 ? [] : storage.listAuditLogs(id, limit)),
  };
  return { ...storage, ...guarded };
}
