/** Errors and slug rules for organizations (one company that owns many tenants). */
import { TENANT_SLUG_MAX_LENGTH, TENANT_SLUG_PATTERN } from './slug.js';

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

/** Thrown when an organization slug is not allowed (same rules as tenant slugs). */
export class InvalidOrganizationSlugError extends Error {
  readonly slug: unknown;
  constructor(slug: unknown, reason: string) {
    super(`[tenant-core] Invalid organization slug ${JSON.stringify(slug)}: ${reason}`);
    this.name = 'InvalidOrganizationSlugError';
    this.slug = slug;
  }
}

/** Thrown when another organization already uses this slug. */
export class OrganizationSlugTakenError extends Error {
  readonly slug: string;
  constructor(slug: string) {
    super(`[tenant-core] Organization slug "${slug}" already exists`);
    this.name = 'OrganizationSlugTakenError';
    this.slug = slug;
  }
}

/**
 * Organization slugs follow the tenant slug rules: lowercase letters, digits and
 * underscore, 1–50 characters (e.g. `acme_group`). Returns the slug or throws.
 */
export function assertValidOrganizationSlug(slug: unknown): string {
  if (typeof slug !== 'string' || slug.length === 0) {
    throw new InvalidOrganizationSlugError(slug, 'slug must be a non-empty string');
  }
  if (slug.length > TENANT_SLUG_MAX_LENGTH) {
    throw new InvalidOrganizationSlugError(slug, `slug must be at most ${TENANT_SLUG_MAX_LENGTH} characters (got ${slug.length})`);
  }
  if (!TENANT_SLUG_PATTERN.test(slug)) {
    throw new InvalidOrganizationSlugError(slug, 'only lowercase letters, digits and underscore are allowed (pattern ^[a-z0-9_]+$)');
  }
  return slug;
}
