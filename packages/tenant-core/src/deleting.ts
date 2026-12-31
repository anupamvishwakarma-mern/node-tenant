import type { Tenant } from './types.js';

/** Set in `metadata` while deleteTenant() drops the tenant's schema or database. */
export const DELETING = 'nodeTenantDeleting';

/** Set on the record that stays after deleteTenant() so nobody gets the slug (and the old data) again. */
export const DELETED = 'nodeTenantDeleted';

export const isDeleted = (tenant: Tenant | null | undefined): boolean => tenant?.metadata?.[DELETED] === true;

/** Throws when deleteTenant() started for this tenant and did not finish. Setting the status to active cancels it. */
export function assertNotBeingDeleted(tenant: Tenant): void {
  if (tenant.status === 'inactive' && tenant.metadata?.[DELETING] === true) {
    throw new Error(`[tenant-core] Tenant "${tenant.slug}" is being deleted. If the deletion failed, call deleteTenant() again.`);
  }
}
