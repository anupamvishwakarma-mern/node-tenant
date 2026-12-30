import { describe, it, expect } from 'vitest';
import { createTenant } from '../index.js';
import { createMemoryAdapter } from '../testing.js';

describe('empty values never mean "any tenant"', () => {
  it('denies access, lists nothing and keeps the tenant id', async () => {
    const tenant = createTenant({ strategy: 'tenantId', resolver: 'header', adapter: createMemoryAdapter() });
    const a = await tenant.addTenant({ name: 'A', slug: 'a' });
    const b = await tenant.addTenant({ name: 'B', slug: 'b' });
    const doc = { resourceType: 'doc', resourceId: 'd1' };
    await tenant.manager.shareResource({ ...doc, ownerTenantId: a.id, targetTenantId: b.id, permission: 'write' });
    for (const bad of [undefined, null, '', { not: '' }]) {
      const v = bad as unknown as string;
      expect(await tenant.manager.canAccessResource({ ...doc, tenantId: v, required: 'write' })).toBe(false);
      expect(await tenant.manager.canAccessResource({ ...doc, resourceId: v, tenantId: b.id, required: 'read' })).toBe(false);
      expect(await tenant.storage.getResourceShares({ ...doc, targetTenantId: v })).toEqual([]);
      expect(await tenant.storage.getRelationships(v)).toEqual([]);
      expect(await tenant.storage.listAuditLogs(v)).toEqual([]);
    }
    expect(await tenant.manager.canAccessResource({ ...doc, tenantId: b.id, required: 'write' })).toBe(true);
    expect((await tenant.manager.updateTenant(a.id, { id: 'other', name: 'A2' } as never)).id).toBe(a.id);
  });
});
