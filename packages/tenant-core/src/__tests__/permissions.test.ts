import { describe, it, expect } from 'vitest';
import { PermissionEngine } from '../permissions.js';
import { createInMemoryStorage } from './in-memory-storage.js';

describe('PermissionEngine', () => {
  it('satisfies: owner satisfies all', () => {
    expect(PermissionEngine.satisfies('owner', 'read')).toBe(true);
    expect(PermissionEngine.satisfies('owner', 'write')).toBe(true);
    expect(PermissionEngine.satisfies('owner', 'admin')).toBe(true);
    expect(PermissionEngine.satisfies('owner', 'owner')).toBe(true);
  });

  it('satisfies: read does not satisfy write', () => {
    expect(PermissionEngine.satisfies('read', 'write')).toBe(false);
  });

  it('satisfies: admin satisfies write and read but not owner', () => {
    expect(PermissionEngine.satisfies('admin', 'write')).toBe(true);
    expect(PermissionEngine.satisfies('admin', 'owner')).toBe(false);
  });

  it('canAccess returns true when share exists with sufficient permission', async () => {
    const storage = createInMemoryStorage();
    const owner = await storage.createTenant({ name: 'O', slug: 'o', strategy: 'tenantId', status: 'active', config: {} });
    const target = await storage.createTenant({ name: 'T', slug: 't', strategy: 'tenantId', status: 'active', config: {} });

    await storage.createResourceShare({
      resourceType: 'doc',
      resourceId: 'doc-1',
      ownerTenantId: owner.id,
      targetTenantId: target.id,
      permission: 'write',
    });

    const canWrite = await PermissionEngine.canAccess(storage, {
      tenantId: target.id,
      resourceType: 'doc',
      resourceId: 'doc-1',
      required: 'write',
    });
    expect(canWrite).toBe(true);

    const canAdmin = await PermissionEngine.canAccess(storage, {
      tenantId: target.id,
      resourceType: 'doc',
      resourceId: 'doc-1',
      required: 'admin',
    });
    expect(canAdmin).toBe(false);
  });
});
