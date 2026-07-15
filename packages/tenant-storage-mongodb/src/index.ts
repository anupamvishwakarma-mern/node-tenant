import { randomUUID } from 'node:crypto';
import type { Db } from 'mongodb';
import type {
  StorageAdapter,
  Tenant,
  Organization,
  TenantDomain,
  TenantRelationship,
  ResourceShare,
  AuditLog,
} from '@node-tenant/tenant-core';

/**
 * Create a MongoDB-backed StorageAdapter for @node-tenant/tenant.
 *
 * Usage:
 *   const storage = createMongoStorage(mongoDb);
 *   const manager = new TenantManager({ storage });
 */
export function createMongoStorage(db: Db): StorageAdapter {
  const tenants = () => db.collection('tenants');
  const orgs = () => db.collection('tenant_organizations');
  const domains = () => db.collection('tenant_domains');
  const rels = () => db.collection('tenant_relationships');
  const shares = () => db.collection('resource_shares');
  const audit = () => db.collection('audit_logs');

  function id() {
    return randomUUID();
  }

  function strip(doc: unknown): Record<string, unknown> {
    const { _id, ...rest } = doc as Record<string, unknown>;
    void _id;
    return rest;
  }

  return {
    async createTenant(data) {
      const doc = { id: id(), ...data, createdAt: new Date(), updatedAt: new Date() };
      await tenants().insertOne({ _id: doc.id as any, ...doc });
      return strip(doc) as unknown as Tenant;
    },
    async getTenant(id) {
      const doc = await tenants().findOne({ id });
      return doc ? strip(doc) as unknown as Tenant : null;
    },
    async getTenantBySlug(slug) {
      const doc = await tenants().findOne({ slug });
      return doc ? strip(doc) as unknown as Tenant : null;
    },
    async updateTenant(tenantId, data) {
      await tenants().updateOne({ id: tenantId }, { $set: { ...data, updatedAt: new Date() } });
      const doc = await tenants().findOne({ id: tenantId });
      return strip(doc!) as unknown as Tenant;
    },
    async deleteTenant(tenantId) {
      await tenants().deleteOne({ id: tenantId });
    },
    async listTenants(filter) {
      const docs = await tenants().find(filter as any ?? {}).toArray();
      return docs.map((d) => strip(d) as unknown as Tenant);
    },

    async createOrganization(data) {
      const doc = { id: id(), ...data, createdAt: new Date(), updatedAt: new Date() };
      await orgs().insertOne({ _id: doc.id as any, ...doc });
      return strip(doc) as unknown as Organization;
    },
    async getOrganization(orgId) {
      const doc = await orgs().findOne({ id: orgId });
      return doc ? strip(doc) as unknown as Organization : null;
    },
    async updateOrganization(orgId, data) {
      await orgs().updateOne({ id: orgId }, { $set: data });
      const doc = await orgs().findOne({ id: orgId });
      return strip(doc!) as unknown as Organization;
    },
    async deleteOrganization(orgId) {
      await orgs().deleteOne({ id: orgId });
    },
    async listOrganizations() {
      const docs = await orgs().find({}).toArray();
      return docs.map((d) => strip(d) as unknown as Organization);
    },

    async createDomain(data) {
      const doc = { id: id(), ...data, createdAt: new Date() };
      await domains().insertOne({ _id: doc.id as any, ...doc });
      return strip(doc) as unknown as TenantDomain;
    },
    async getDomainByHost(host) {
      const doc = await domains().findOne({ domain: host });
      return doc ? strip(doc) as unknown as TenantDomain : null;
    },
    async deleteDomain(domainId) {
      await domains().deleteOne({ id: domainId });
    },

    async createRelationship(data) {
      const doc = { id: id(), ...data, createdAt: new Date() };
      await rels().insertOne({ _id: doc.id as any, ...doc });
      return strip(doc) as unknown as TenantRelationship;
    },
    async getRelationships(tenantId) {
      const docs = await rels().find({
        $or: [{ sourceTenantId: tenantId }, { targetTenantId: tenantId }],
      }).toArray();
      return docs.map((d) => strip(d) as unknown as TenantRelationship);
    },
    async deleteRelationship(relId) {
      await rels().deleteOne({ id: relId });
    },

    async createResourceShare(data) {
      const doc = { id: id(), ...data, createdAt: new Date() };
      await shares().insertOne({ _id: doc.id as any, ...doc });
      return strip(doc) as unknown as ResourceShare;
    },
    async getResourceShares(filter) {
      const query: Record<string, unknown> = {};
      if (filter.resourceType) query['resourceType'] = filter.resourceType;
      if (filter.resourceId) query['resourceId'] = filter.resourceId;
      if (filter.ownerTenantId) query['ownerTenantId'] = filter.ownerTenantId;
      if (filter.targetTenantId) query['targetTenantId'] = filter.targetTenantId;
      const docs = await shares().find(query).toArray();
      return docs.map((d) => strip(d) as unknown as ResourceShare);
    },
    async deleteResourceShare(shareId) {
      await shares().deleteOne({ id: shareId });
    },

    async createAuditLog(data) {
      const doc = { id: id(), ...data, createdAt: new Date() };
      await audit().insertOne({ _id: doc.id as any, ...doc });
      return strip(doc) as unknown as AuditLog;
    },
    async listAuditLogs(tenantId, limit = 100) {
      const docs = await audit()
        .find({ tenantId })
        .sort({ createdAt: -1 })
        .limit(limit)
        .toArray();
      return docs.map((d) => strip(d) as unknown as AuditLog);
    },
  };
}
