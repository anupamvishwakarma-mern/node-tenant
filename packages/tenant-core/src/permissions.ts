import type { Permission, PermissionResource, ResourceShare, StorageAdapter } from './types.js';

/**
 * True when a share has expired at `now`.
 * - no `expiresAt` → never expires
 * - expires AT `expiresAt` (not after)
 * - `expiresAt` may be a Date or a string (e.g. from JSON); an unreadable value counts as expired (fail closed)
 */
export function isShareExpired(share: Pick<ResourceShare, 'expiresAt'>, now: Date = new Date()): boolean {
  const raw = share.expiresAt as Date | string | number | null | undefined;
  if (raw === undefined || raw === null) return false;
  const time = new Date(raw).getTime();
  if (Number.isNaN(time)) return true;
  return time <= now.getTime();
}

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
   * Expired shares (`expiresAt` in the past) grant nothing.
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

    // An empty value (e.g. `current()?.id` outside a request) must never match "any tenant".
    if ([tenantId, resourceType, resourceId].some((v) => typeof v !== 'string' || !v)) return false;

    // MySQL and SQL Server compare text without case and accents by default. Ids must match exactly.
    const isSame = (s: ResourceShare) => s.resourceType === resourceType && s.resourceId === resourceId;

    const shares = await storage.getResourceShares({
      resourceType,
      resourceId,
      targetTenantId: tenantId,
    });

    const now = new Date();
    for (const share of shares) {
      if (!isSame(share)) continue;
      if (isShareExpired(share, now)) continue;
      if (PermissionEngine.satisfies(share.permission, required)) return true;
    }

    const owned = await storage.getResourceShares({
      resourceType,
      resourceId,
      ownerTenantId: tenantId,
    });

    return owned.some(isSame);
  },
};
