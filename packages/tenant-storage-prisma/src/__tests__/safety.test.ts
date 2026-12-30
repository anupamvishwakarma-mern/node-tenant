import { describe, it, expect, vi } from 'vitest';
import { createPrismaStorage } from '../index.js';

const model = () => ({
  findMany: vi.fn(async () => [{ leaked: true }]),
  findUnique: vi.fn(async () => ({ id: '1', slug: 'acme' })),
  update: vi.fn(async () => ({ id: '1', slug: 'acme' })),
});
const prisma = {
  tenant: model(), tenantOrganization: model(), tenantDomain: model(),
  tenantRelationship: model(), resourceShare: model(), auditLog: model(),
};
const storage = createPrismaStorage(prisma);

describe('createPrismaStorage guards', () => {
  it('never queries with an empty or non-text tenant id', async () => {
    for (const bad of [undefined, null, '', { not: '' }]) {
      const v = bad as unknown as string;
      expect(await storage.getResourceShares({ targetTenantId: v })).toEqual([]);
      expect(await storage.getRelationships(v)).toEqual([]);
      expect(await storage.listAuditLogs(v)).toEqual([]);
      expect(await storage.getDomainByHost(v)).toBeNull();
    }
    for (const m of [prisma.resourceShare, prisma.tenantRelationship, prisma.auditLog]) expect(m.findMany).not.toHaveBeenCalled();
  });

  it('updates only known fields', async () => {
    await storage.updateTenant('1', { name: 'N', id: '2', strategy: 'schema', domains: { create: {} } } as never);
    expect(prisma.tenant.update).toHaveBeenCalledWith({ where: { id: '1' }, data: { name: 'N' } });
  });

  it('matches a slug exactly', async () => {
    expect(await storage.getTenantBySlug('ACME')).toBeNull();
    expect((await storage.getTenantBySlug('acme'))?.id).toBe('1');
  });
});
