import { randomUUID } from 'node:crypto';
import type { Sequelize, ModelStatic, Model } from 'sequelize';
import { DataTypes } from 'sequelize';
import type { StorageAdapter, Tenant, Organization } from '@node-tenant/tenant-core';

export function defineModels(sequelize: Sequelize) {
  const TenantOrganization = sequelize.define('TenantOrganization', {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    name: { type: DataTypes.STRING, allowNull: false },
    slug: { type: DataTypes.STRING, allowNull: false, unique: true },
    metadata: { type: DataTypes.JSON },
  }, { tableName: 'tenant_organizations', underscored: true });

  const TenantModel = sequelize.define('Tenant', {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    organizationId: { type: DataTypes.UUID },
    name: { type: DataTypes.STRING, allowNull: false },
    slug: { type: DataTypes.STRING, allowNull: false, unique: true },
    strategy: { type: DataTypes.STRING, defaultValue: 'tenantId' },
    status: { type: DataTypes.STRING, defaultValue: 'active' },
    config: { type: DataTypes.JSON, defaultValue: {} },
    metadata: { type: DataTypes.JSON },
  }, { tableName: 'tenants', underscored: true });

  const TenantDomain = sequelize.define('TenantDomain', {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    tenantId: { type: DataTypes.UUID, allowNull: false },
    domain: { type: DataTypes.STRING, allowNull: false, unique: true },
    isPrimary: { type: DataTypes.BOOLEAN, defaultValue: false },
  }, { tableName: 'tenant_domains', underscored: true, timestamps: false });

  const TenantRelationship = sequelize.define('TenantRelationship', {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    sourceTenantId: { type: DataTypes.UUID, allowNull: false },
    targetTenantId: { type: DataTypes.UUID, allowNull: false },
    type: { type: DataTypes.STRING, allowNull: false },
    metadata: { type: DataTypes.JSON },
  }, { tableName: 'tenant_relationships', underscored: true, timestamps: false });

  const ResourceShare = sequelize.define('ResourceShare', {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    resourceType: { type: DataTypes.STRING, allowNull: false },
    resourceId: { type: DataTypes.STRING, allowNull: false },
    ownerTenantId: { type: DataTypes.UUID, allowNull: false },
    targetTenantId: { type: DataTypes.UUID, allowNull: false },
    permission: { type: DataTypes.STRING, defaultValue: 'read' },
    expiresAt: { type: DataTypes.DATE },
    metadata: { type: DataTypes.JSON },
  }, { tableName: 'resource_shares', underscored: true, timestamps: false });

  const AuditLog = sequelize.define('AuditLog', {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    tenantId: { type: DataTypes.UUID, allowNull: false },
    action: { type: DataTypes.STRING, allowNull: false },
    actorId: { type: DataTypes.STRING },
    resourceType: { type: DataTypes.STRING },
    resourceId: { type: DataTypes.STRING },
    metadata: { type: DataTypes.JSON },
  }, { tableName: 'audit_logs', underscored: true, updatedAt: false });

  return { TenantOrganization, TenantModel, TenantDomain, TenantRelationship, ResourceShare, AuditLog };
}

export function createSequelizeStorage(sequelize: Sequelize): StorageAdapter {
  const { TenantOrganization, TenantModel, TenantDomain, TenantRelationship, ResourceShare, AuditLog } =
    defineModels(sequelize);

  return {
    async createTenant(data) {
      const t = await TenantModel.create(data as any);
      return t.toJSON() as Tenant;
    },
    async getTenant(id) {
      const t = await TenantModel.findByPk(id);
      return t ? (t.toJSON() as Tenant) : null;
    },
    async getTenantBySlug(slug) {
      const t = await TenantModel.findOne({ where: { slug } });
      return t ? (t.toJSON() as Tenant) : null;
    },
    async updateTenant(id, data) {
      await TenantModel.update(data as any, { where: { id } });
      const t = await TenantModel.findByPk(id);
      return t!.toJSON() as Tenant;
    },
    async deleteTenant(id) { await TenantModel.destroy({ where: { id } }); },
    async listTenants(filter) {
      const rows = await TenantModel.findAll({ where: (filter ?? {}) as any });
      return rows.map((r) => r.toJSON() as Tenant);
    },

    async createOrganization(data) {
      const o = await TenantOrganization.create(data as any);
      return o.toJSON() as Organization;
    },
    async getOrganization(id) {
      const o = await TenantOrganization.findByPk(id);
      return o ? (o.toJSON() as Organization) : null;
    },
    async updateOrganization(id, data) {
      await TenantOrganization.update(data as any, { where: { id } });
      const o = await TenantOrganization.findByPk(id);
      return o!.toJSON() as Organization;
    },
    async deleteOrganization(id) { await TenantOrganization.destroy({ where: { id } }); },
    async listOrganizations() {
      const rows = await TenantOrganization.findAll();
      return rows.map((r) => r.toJSON() as Organization);
    },

    async createDomain(data) { return (await TenantDomain.create(data as any)).toJSON() as any; },
    async getDomainByHost(host) { return (await TenantDomain.findOne({ where: { domain: host } }))?.toJSON() as any ?? null; },
    async deleteDomain(id) { await TenantDomain.destroy({ where: { id } }); },

    async createRelationship(data) { return (await TenantRelationship.create(data as any)).toJSON() as any; },
    async getRelationships(tenantId) {
      if (typeof tenantId !== 'string' || !tenantId) return [];
      const { Op } = await import('sequelize');
      const rows = await TenantRelationship.findAll({ where: { [Op.or]: [{ sourceTenantId: tenantId }, { targetTenantId: tenantId }] } });
      return rows.map((r) => r.toJSON() as any);
    },
    async deleteRelationship(id) { await TenantRelationship.destroy({ where: { id } }); },

    async createResourceShare(data) { return (await ResourceShare.create(data as any)).toJSON() as any; },
    async getResourceShares(filter) {
      // An empty or non-text value must never mean "any tenant".
      if (Object.values(filter).some((v) => typeof v !== 'string' || !v)) return [];
      const rows = await ResourceShare.findAll({ where: filter as any });
      return rows.map((r) => r.toJSON() as any);
    },
    async deleteResourceShare(id) { await ResourceShare.destroy({ where: { id } }); },

    async createAuditLog(data) { return (await AuditLog.create({ ...data as any, createdAt: new Date() })).toJSON() as any; },
    async listAuditLogs(tenantId, limit = 100) {
      if (typeof tenantId !== 'string' || !tenantId) return [];
      const rows = await AuditLog.findAll({ where: { tenantId }, order: [['createdAt', 'DESC']], limit });
      return rows.map((r) => r.toJSON() as any);
    },
  };
}
