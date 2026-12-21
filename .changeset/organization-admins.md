---
"@node-tenant/tenant-core": minor
"@node-tenant/tenant-storage-mongodb": patch
---

Organizations: one company, many tenants — and organization admins who switch between them safely.

**tenant-core**

- `deleteOrganization(id)` now refuses to delete an organization that still has tenants (`OrganizationNotEmptyError`). `deleteOrganization(id, { detachTenants: true })` clears `organizationId` on its tenants first (tenants and data stay). Unknown ids throw `OrganizationNotFoundError`.
- Organization slugs follow the tenant slug rules (`acme_group`; `InvalidOrganizationSlugError`) and must be unique (`OrganizationSlugTakenError`, also under concurrency). New `getOrganizationBySlug(slug)`.
- New `getOrganization(id)`, `getTenantsForOrg(orgId)`, `attachTenant(tenantId, orgId)` and `detachTenant(tenantId)` on `TenantManager`, with `organization.tenant.attached` / `organization.tenant.detached` events and audit logs. Both sides must exist; a tenant never moves to another organization silently (`TenantInOtherOrganizationError` — detach first). `createTenant` / `updateTenant` with an `organizationId` follow the same rules.
- New `createTenant({ orgAccess: { getRole(userId, organizationId), secret } })`: `listMyTenants()`, `switchTenant()` (signed HMAC switch token), `verifySwitch()` and `orgAdminMiddleware()`. Every request re-checks the user, the `orgAdmin` role, the tenant's organization, the organization and the tenant's status; any error or a slow callback denies. Forged tenant/organization headers are deleted on admin routes. Every switch and denied attempt is written to `audit_logs`.
- New `tenantCacheKey(...parts)` and `ctx.orgAdmin` on the tenant context.
- `@node-tenant/tenant-core/testing`: new `defineOrganizationContractTests()`; the adapter contract suite now includes the organization cases.

**tenant-storage-mongodb**

- `updateTenant()` with `null` / `undefined` now removes the field (`$unset`), so `detachTenant()` really clears `organizationId`.
- New unique index on `tenant_organizations.slug` (created automatically with the other indexes).
