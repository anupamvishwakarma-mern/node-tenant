/**
 * Tenant slug validation.
 *
 * A slug is used to build database names (`tenant_<slug>`), schema names and
 * SQL identifiers, so it must be safe BEFORE it reaches any database code.
 *
 * Allowed: lowercase letters, digits and underscore — `^[a-z0-9_]+$`
 * Length:  1 – 50 characters (keeps `tenant_<slug>` under MongoDB's 64-byte
 *          database-name limit and PostgreSQL's 63-char identifier limit).
 */

export const TENANT_SLUG_PATTERN = /^[a-z0-9_]+$/;
export const TENANT_SLUG_MAX_LENGTH = 50;

export class InvalidTenantSlugError extends Error {
  readonly slug: unknown;

  constructor(slug: unknown, reason: string) {
    super(`[tenant-core] Invalid tenant slug ${JSON.stringify(slug)}: ${reason}`);
    this.name = 'InvalidTenantSlugError';
    this.slug = slug;
  }
}

/** Returns true when `slug` is safe to use in a database name or SQL identifier. */
export function isValidTenantSlug(slug: unknown): slug is string {
  return (
    typeof slug === 'string' &&
    slug.length > 0 &&
    slug.length <= TENANT_SLUG_MAX_LENGTH &&
    TENANT_SLUG_PATTERN.test(slug)
  );
}

/**
 * Throws `InvalidTenantSlugError` if `slug` is not safe; returns it unchanged otherwise.
 */
export function assertValidTenantSlug(slug: unknown): string {
  if (typeof slug !== 'string' || slug.length === 0) {
    throw new InvalidTenantSlugError(slug, 'slug must be a non-empty string');
  }
  if (slug.length > TENANT_SLUG_MAX_LENGTH) {
    throw new InvalidTenantSlugError(
      slug,
      `slug must be at most ${TENANT_SLUG_MAX_LENGTH} characters (got ${slug.length})`,
    );
  }
  if (!TENANT_SLUG_PATTERN.test(slug)) {
    throw new InvalidTenantSlugError(
      slug,
      'only lowercase letters, digits and underscore are allowed (pattern ^[a-z0-9_]+$)',
    );
  }
  return slug;
}
