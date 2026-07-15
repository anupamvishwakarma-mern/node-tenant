import { randomUUID } from 'node:crypto';
import type {
  StorageAdapter,
  Tenant,
  Organization,
  TenantDomain,
  TenantRelationship,
  ResourceShare,
  AuditLog,
} from '../types.js';

/**
 * In-memory StorageAdapter for unit tests.
 */
export function createInMemoryStorage(): StorageAdapter {
  const tenants = new Map<string, Tenant>();
  const orgs = new Map<string, Organization>();
  const domains = new Map<string, TenantDomain>();
  const rels = new Map<string, TenantRelationship>();
  const shares = new Map<string, ResourceShare>();
  const auditLogs = new Map<string, AuditLog>();

  return {
    async createTenant(data) {
      const tenant: Tenant = { id: randomUUID(), ...data, createdAt: new Date(), updatedAt: new Date() };
      tenants.set(tenant.id, tenant);
      return tenant;
    },
    async getTenant(id) { return tenants.get(id) ?? null; },
    async getTenantBySlug(slug) {
      return Array.from(tenants.values()).find((t) => t.slug === slug) ?? null;
    },
    async updateTenant(id, data) {
      const existing = tenants.get(id);
      if (!existing) throw new Error(`Tenant ${id} not found`);
      const updated = { ...existing, ...data, updatedAt: new Date() };
      tenants.set(id, updated);
      return updated;
    },
    async deleteTenant(id) { tenants.delete(id); },
    async listTenants(filter) {
      return Array.from(tenants.values()).filter((t) => {
        if (!filter) return true;
        return Object.entries(filter).every(([k, v]) => (t as any)[k] === v);
      });
    },

    async createOrganization(data) {
      const org: Organization = { id: randomUUID(), ...data, createdAt: new Date(), updatedAt: new Date() };
      orgs.set(org.id, org);
      return org;
    },
    async getOrganization(id) { return orgs.get(id) ?? null; },
    async updateOrganization(id, data) {
      const existing = orgs.get(id);
      if (!existing) throw new Error(`Organization ${id} not found`);
      const updated = { ...existing, ...data, updatedAt: new Date() };
      orgs.set(id, updated);
      return updated;
    },
    async deleteOrganization(id) { orgs.delete(id); },
    async listOrganizations() { return Array.from(orgs.values()); },

    async createDomain(data) {
      const d: TenantDomain = { id: randomUUID(), ...data, createdAt: new Date() };
      domains.set(d.id, d);
      return d;
    },
    async getDomainByHost(host) {
      return Array.from(domains.values()).find((d) => d.domain === host) ?? null;
    },
    async deleteDomain(id) { domains.delete(id); },

    async createRelationship(data) {
      const r: TenantRelationship = { id: randomUUID(), ...data, createdAt: new Date() };
      rels.set(r.id, r);
      return r;
    },
    async getRelationships(tenantId) {
      return Array.from(rels.values()).filter(
        (r) => r.sourceTenantId === tenantId || r.targetTenantId === tenantId,
      );
    },
    async deleteRelationship(id) { rels.delete(id); },

    async createResourceShare(data) {
      const s: ResourceShare = { id: randomUUID(), ...data, createdAt: new Date() };
      shares.set(s.id, s);
      return s;
    },
    async getResourceShares(filter) {
      return Array.from(shares.values()).filter((s) => {
        if (filter.resourceType && s.resourceType !== filter.resourceType) return false;
        if (filter.resourceId && s.resourceId !== filter.resourceId) return false;
        if (filter.ownerTenantId && s.ownerTenantId !== filter.ownerTenantId) return false;
        if (filter.targetTenantId && s.targetTenantId !== filter.targetTenantId) return false;
        return true;
      });
    },
    async deleteResourceShare(id) { shares.delete(id); },

    async createAuditLog(data) {
      const log: AuditLog = { id: randomUUID(), ...data, createdAt: new Date() };
      auditLogs.set(log.id, log);
      return log;
    },
    async listAuditLogs(tenantId, limit = 100) {
      return Array.from(auditLogs.values())
        .filter((l) => l.tenantId === tenantId)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .slice(0, limit);
    },
  };
}
