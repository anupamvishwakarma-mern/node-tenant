import type { PrismaClient } from '@prisma/client';
import type {
  StorageAdapter,
  Tenant,
  Organization,
  TenantDomain,
  TenantRelationship,
  ResourceShare,
  AuditLog,
} from '@node-tenant/tenant-core';

function toTenant(raw: any): Tenant {
  return {
    id: raw.id,
    organizationId: raw.organizationId ?? undefined,
    name: raw.name,
    slug: raw.slug,
    strategy: raw.strategy as Tenant['strategy'],
    status: raw.status as Tenant['status'],
    config: (raw.config as Record<string, unknown>) ?? {},
    metadata: (raw.metadata as Record<string, unknown>) ?? undefined,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

/** A unique-constraint error (Prisma P2002) becomes a clear message; anything else is rethrown as is. */
function rethrowUnique(message: string) {
  return (err: unknown): never => {
    if ((err as { code?: string } | null)?.code === 'P2002') {
      throw new Error(`[tenant-storage-prisma] ${message}`, { cause: err });
    }
    throw err;
  };
}

function toOrg(raw: any): Organization {
  return {
    id: raw.id,
    name: raw.name,
    slug: raw.slug,
    metadata: (raw.metadata as Record<string, unknown>) ?? undefined,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

/**
 * Create a Prisma-backed StorageAdapter for the @node-tenant/tenant public control layer.
 *
 * Usage:
 *   const storage = createPrismaStorage(prisma);
 *   const manager = new TenantManager({ storage });
 */
export function createPrismaStorage(prisma: PrismaClient): StorageAdapter {
  return {
    // ── Tenants ──────────────────────────────────────────────────────────────
    async createTenant(data) {
      const raw = await (prisma as any).tenant
        .create({
          data: {
            name: data.name,
            slug: data.slug,
            organizationId: data.organizationId,
            strategy: data.strategy,
            status: data.status,
            config: data.config ?? {},
            metadata: data.metadata ?? undefined,
          },
        })
        .catch(rethrowUnique(`Tenant slug "${data.slug}" already exists`));
      return toTenant(raw);
    },

    async getTenant(id) {
      const raw = await (prisma as any).tenant.findUnique({ where: { id } });
      return raw ? toTenant(raw) : null;
    },

    async getTenantBySlug(slug) {
      const raw = await (prisma as any).tenant.findUnique({ where: { slug } });
      return raw ? toTenant(raw) : null;
    },

    async updateTenant(id, data) {
      const raw = await (prisma as any).tenant.update({ where: { id }, data });
      return toTenant(raw);
    },

    async deleteTenant(id) {
      await (prisma as any).tenant.delete({ where: { id } });
    },

    async listTenants(filter) {
      const raws = await (prisma as any).tenant.findMany({ where: filter ?? {} });
      return raws.map(toTenant);
    },

    // ── Organizations ─────────────────────────────────────────────────────────
    async createOrganization(data) {
      const raw = await (prisma as any).tenantOrganization.create({ data });
      return toOrg(raw);
    },

    async getOrganization(id) {
      const raw = await (prisma as any).tenantOrganization.findUnique({ where: { id } });
      return raw ? toOrg(raw) : null;
    },

    async updateOrganization(id, data) {
      const raw = await (prisma as any).tenantOrganization.update({ where: { id }, data });
      return toOrg(raw);
    },

    async deleteOrganization(id) {
      await (prisma as any).tenantOrganization.delete({ where: { id } });
    },

    async listOrganizations() {
      const raws = await (prisma as any).tenantOrganization.findMany();
      return raws.map(toOrg);
    },

    // ── Domains ───────────────────────────────────────────────────────────────
    async createDomain(data) {
      return (prisma as any).tenantDomain
        .create({ data: { ...data, domain: data.domain.toLowerCase() } })
        .catch(rethrowUnique(`Domain "${data.domain}" already exists`)) as Promise<TenantDomain>;
    },

    async getDomainByHost(host) {
      return (prisma as any).tenantDomain.findUnique({ where: { domain: host.toLowerCase() } }) as Promise<TenantDomain | null>;
    },

    async deleteDomain(id) {
      await (prisma as any).tenantDomain.delete({ where: { id } });
    },

    // ── Relationships ─────────────────────────────────────────────────────────
    async createRelationship(data) {
      return (prisma as any).tenantRelationship.create({ data }) as Promise<TenantRelationship>;
    },

    async getRelationships(tenantId) {
      return (prisma as any).tenantRelationship.findMany({
        where: {
          OR: [{ sourceTenantId: tenantId }, { targetTenantId: tenantId }],
        },
      }) as Promise<TenantRelationship[]>;
    },

    async deleteRelationship(id) {
      await (prisma as any).tenantRelationship.delete({ where: { id } });
    },

    // ── Resource shares ───────────────────────────────────────────────────────
    async createResourceShare(data) {
      return (prisma as any).resourceShare.create({ data }) as Promise<ResourceShare>;
    },

    async getResourceShares(filter) {
      const where: Record<string, unknown> = {};
      if (filter.resourceType) where['resourceType'] = filter.resourceType;
      if (filter.resourceId) where['resourceId'] = filter.resourceId;
      if (filter.ownerTenantId) where['ownerTenantId'] = filter.ownerTenantId;
      if (filter.targetTenantId) where['targetTenantId'] = filter.targetTenantId;
      return (prisma as any).resourceShare.findMany({ where }) as Promise<ResourceShare[]>;
    },

    async deleteResourceShare(id) {
      await (prisma as any).resourceShare.delete({ where: { id } });
    },

    // ── Audit ─────────────────────────────────────────────────────────────────
    async createAuditLog(data) {
      return (prisma as any).auditLog.create({
        data: { ...data, createdAt: new Date() },
      }) as Promise<AuditLog>;
    },

    async listAuditLogs(tenantId, limit = 100) {
      return (prisma as any).auditLog.findMany({
        where: { tenantId },
        orderBy: { createdAt: 'desc' },
        take: limit,
      }) as Promise<AuditLog[]>;
    },
  };
}
