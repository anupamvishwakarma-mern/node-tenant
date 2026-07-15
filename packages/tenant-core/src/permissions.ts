import type { Permission, PermissionResource, StorageAdapter } from './types.js';

const PERMISSION_RANK: Record<Permission, number> = {
  read: 1,
  write: 2,
  admin: 3,
  owner: 4,
};

const registeredResources = new Map<string, PermissionResource>();

export const PermissionEngine = {
  /**
   * Register a custom resource type that can be permission-gated.
   */
  registerResource(resource: PermissionResource): void {
    registeredResources.set(resource.type, resource);
  },

  getRegisteredResources(): PermissionResource[] {
    return Array.from(registeredResources.values());
  },

  /**
   * Check whether `required` is satisfied by `granted`.
   * owner ≥ admin ≥ write ≥ read
   */
  satisfies(granted: Permission, required: Permission): boolean {
    return (PERMISSION_RANK[granted] ?? 0) >= (PERMISSION_RANK[required] ?? 0);
  },

  /**
   * Check if tenantId can access the resource (either as owner or through a share).
   */
  async canAccess(
    storage: StorageAdapter,
    opts: {
      tenantId: string;
      resourceType: string;
      resourceId: string;
      required: Permission;
    },
  ): Promise<boolean> {
    const { tenantId, resourceType, resourceId, required } = opts;

    const shares = await storage.getResourceShares({
      resourceType,
      resourceId,
      targetTenantId: tenantId,
    });

    for (const share of shares) {
      if (PermissionEngine.satisfies(share.permission, required)) return true;
    }

    const owned = await storage.getResourceShares({
      resourceType,
      resourceId,
      ownerTenantId: tenantId,
    });

    return owned.length > 0;
  },
};
