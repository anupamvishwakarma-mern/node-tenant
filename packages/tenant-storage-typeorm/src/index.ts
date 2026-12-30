import type { DataSource } from 'typeorm';
import type { StorageAdapter, Tenant, Organization } from '@node-tenant/tenant-core';
import {
  TenantEntity,
  OrganizationEntity,
  TenantDomainEntity,
  TenantRelationshipEntity,
  ResourceShareEntity,
  AuditLogEntity,
} from './entities.js';

export { TenantEntities } from './entities.js';

/**
 * Create a TypeORM-backed StorageAdapter for @node-tenant/tenant.
 *
 * Usage:
 *   const storage = createTypeORMStorage(dataSource);
 *   const manager = new TenantManager({ storage });
 */
export function createTypeORMStorage(dataSource: DataSource): StorageAdapter {
  const tenantRepo = () => dataSource.getRepository(TenantEntity);
  const orgRepo = () => dataSource.getRepository(OrganizationEntity);
  const domainRepo = () => dataSource.getRepository(TenantDomainEntity);
  const relRepo = () => dataSource.getRepository(TenantRelationshipEntity);
  const shareRepo = () => dataSource.getRepository(ResourceShareEntity);
  const auditRepo = () => dataSource.getRepository(AuditLogEntity);

  return {
    async createTenant(data) {
      const entity = tenantRepo().create(data as any);
      return tenantRepo().save(entity) as unknown as Tenant;
    },
    async getTenant(id) {
      return (tenantRepo().findOneBy({ id }) as unknown as Tenant | null);
    },
    async getTenantBySlug(slug) {
      return (tenantRepo().findOneBy({ slug }) as unknown as Tenant | null);
    },
    async updateTenant(id, data) {
      await tenantRepo().update(id, data as any);
      return tenantRepo().findOneByOrFail({ id }) as unknown as Tenant;
    },
    async deleteTenant(id) {
      await tenantRepo().delete(id);
    },
    async listTenants(filter) {
      return tenantRepo().findBy(filter as any) as unknown as Tenant[];
    },

    async createOrganization(data) {
      const entity = orgRepo().create(data as any);
      return orgRepo().save(entity) as unknown as Organization;
    },
    async getOrganization(id) {
      return orgRepo().findOneBy({ id }) as unknown as Organization | null;
    },
    async updateOrganization(id, data) {
      await orgRepo().update(id, data as any);
      return orgRepo().findOneByOrFail({ id }) as unknown as Organization;
    },
    async deleteOrganization(id) {
      await orgRepo().delete(id);
    },
    async listOrganizations() {
      return orgRepo().find() as unknown as Organization[];
    },

    async createDomain(data) {
      const entity = domainRepo().create(data as any);
      return domainRepo().save(entity) as any;
    },
    async getDomainByHost(host) {
      return domainRepo().findOneBy({ domain: host }) as any;
    },
    async deleteDomain(id) {
      await domainRepo().delete(id);
    },

    async createRelationship(data) {
      const entity = relRepo().create(data as any);
      return relRepo().save(entity) as any;
    },
    async getRelationships(tenantId) {
      if (typeof tenantId !== 'string' || !tenantId) return [];
      return relRepo().find({
        where: [{ sourceTenantId: tenantId }, { targetTenantId: tenantId }],
      }) as any;
    },
    async deleteRelationship(id) {
      await relRepo().delete(id);
    },

    async createResourceShare(data) {
      const entity = shareRepo().create(data as any);
      return shareRepo().save(entity) as any;
    },
    async getResourceShares(filter) {
      // An empty or non-text value must never mean "any tenant".
      if (Object.values(filter).some((v) => typeof v !== 'string' || !v)) return [];
      return shareRepo().findBy(filter as any) as any;
    },
    async deleteResourceShare(id) {
      await shareRepo().delete(id);
    },

    async createAuditLog(data) {
      const entity = auditRepo().create({ ...data, createdAt: new Date() } as any);
      return auditRepo().save(entity) as any;
    },
    async listAuditLogs(tenantId, limit = 100) {
      if (typeof tenantId !== 'string' || !tenantId) return [];
      return auditRepo().find({
        where: { tenantId },
        order: { createdAt: 'DESC' },
        take: limit,
      }) as any;
    },
  };
}
