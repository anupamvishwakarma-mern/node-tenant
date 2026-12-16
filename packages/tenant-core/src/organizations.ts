/** Errors for organizations (one company that owns many tenants). */

/** Thrown when an organization id does not exist. */
export class OrganizationNotFoundError extends Error {
  readonly organizationId: string;
  constructor(organizationId: string) {
    super(`[tenant-core] Organization "${organizationId}" not found`);
    this.name = 'OrganizationNotFoundError';
    this.organizationId = organizationId;
  }
}

/** Thrown by deleteOrganization() when the organization still has tenants. */
export class OrganizationNotEmptyError extends Error {
  readonly organizationId: string;
  readonly tenantIds: string[];
  constructor(organizationId: string, tenantIds: string[]) {
    super(
      `[tenant-core] Organization "${organizationId}" still has ${tenantIds.length} tenant(s). ` +
        'Detach or delete them first, or call deleteOrganization(id, { detachTenants: true }).',
    );
    this.name = 'OrganizationNotEmptyError';
    this.organizationId = organizationId;
    this.tenantIds = tenantIds;
  }
}

/** Thrown by attachTenant() when the tenant already belongs to ANOTHER organization. */
export class TenantInOtherOrganizationError extends Error {
  readonly tenantId: string;
  readonly organizationId: string;
  constructor(tenantId: string, organizationId: string) {
    super(
      `[tenant-core] Tenant "${tenantId}" already belongs to organization "${organizationId}". ` +
        'Call detachTenant() first, then attach it to the new organization.',
    );
    this.name = 'TenantInOtherOrganizationError';
    this.tenantId = tenantId;
    this.organizationId = organizationId;
  }
}

export interface DeleteOrganizationOptions {
  /**
   * Default `false`: refuse to delete an organization that still has tenants
   * (throws OrganizationNotEmptyError). `true`: clear `organizationId` on every
   * tenant of the organization first. The tenants and their data are NOT deleted.
   */
  detachTenants?: boolean;
}
