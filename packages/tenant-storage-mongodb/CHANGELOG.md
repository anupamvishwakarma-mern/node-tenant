# @node-tenant/tenant-storage-mongodb

## 0.2.5

### Patch Changes

- Requires `tenant-core` 0.3.4. No change to this package's own code.

## 0.2.4

### Patch Changes

- Two `attachTenant()` calls at once can't put a tenant in two organizations (`claimOrganization()`).
- **Security:** operator objects such as `{ "$ne": null }` are refused as ids and filter values, and an empty tenant id returns nothing.
- **Security:** new tenants, organizations and domains are refused until the unique slug or domain index exists.
- **Security:** a tenant can no longer use or drop the database that holds the tenant list.
- Sharing a resource again keeps one record. `updateTenant()` changes known fields only, and `createTenant()` ignores a caller's `id`.
- New unique index on `tenants.id`. `mongooseStorage()` works after a reconnect.
- Updated dependencies
  - @node-tenant/tenant-core@0.3.3

## 0.2.3

### Patch Changes

- The npm page now links to the docs (node-tenant.com), the GitHub repository and the issue tracker.
- Updated dependencies
- Updated dependencies
  - @node-tenant/tenant-core@0.3.2

## 0.2.2

### Patch Changes

- Domains are saved and found in lower case. Deleting a tenant removes its domains, shares and relationships.
- Updated dependencies
  - @node-tenant/tenant-core@0.3.1

## 0.2.1

### Patch Changes

- a772f0b: Organizations: one company, many tenants — and organization admins who switch between them safely.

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

- Updated dependencies [a772f0b]
  - @node-tenant/tenant-core@0.3.0

## 0.2.0

### Minor Changes

- fcb267f: Beginner-friendly setup and safer tenant slugs.

  - tenant-core: new `createTenant({ strategy, resolver, storage })` one-call setup (returns `manager`, `resolver`, `addTenant`, `ensureTenant`, `current`, `runAsTenant`); pass it straight to `tenantMiddleware()`.
  - tenant-core: tenant slugs are validated (`^[a-z0-9_]+$`, max 50 chars) before they reach storage or any database name; duplicate slugs are rejected. New exports `isValidTenantSlug`, `assertValidTenantSlug`, `InvalidTenantSlugError`.
  - tenant-core: `runAsTenant()` now awaits the callback inside the tenant context, so lazy thenables (e.g. a Mongoose Query) run as the tenant.
  - tenant-mongoose: new `tenantIdPlugin` for the `tenantId` strategy (shared database, automatic `tenantId` filter). Works with Mongoose 8 and 9.
  - tenant-mongoose: fix `createConnectionPool` crashing in ESM (`Dynamic require of "mongoose"`); it now uses `createConnection(uri, { dbName })` and validates the slug.
  - tenant-mongodb: `switchTenant()` is typed to return `Db`; unsafe slugs are refused before building a database name.
  - tenant-express / tenant-storage-mongodb: tests added; docs rewritten.
  - tenant-core: `tenant.middleware()` — zero-argument Express/Connect middleware from `createTenant()` (framework-agnostic, works with plain `node:http`). New helpers on the `createTenant()` result: `getTenant`, `listTenants`, `deleteTenant`. New `TenantManager.notifyResolved()`.
  - tenant-storage-mongodb: new `mongooseStorage(connection?)` — uses Mongoose's default connection when called with no argument and waits for it lazily. `createMongoStorage()` now also accepts a function returning a `Db`. `mongoose` is an optional peer dependency.
  - tenant-express: `tenantMiddleware()` now delegates to the core middleware (same behaviour, one implementation).
  - tenant-mongodb: no longer prints `Database ready` to the console.
  - tenant-core: **fix** — `canAccessResource()` / `PermissionEngine.canAccess()` now ignore expired shares (`expiresAt` at or before now; unreadable dates fail closed). New export `isShareExpired(share, now?)`.
  - tenant-storage-mongodb: **fix** — concurrent requests could create the same tenant slug (or claim the same domain) twice. The adapter now creates its indexes on first use (unique `tenants.slug`, unique `tenant_domains.domain`, plus lookup indexes), turns duplicate-key errors into clear messages, and warns (instead of crashing) if old duplicate data blocks the index. New: `ensureIndexes()`, `{ autoIndex: false }` option, `MONGO_STORAGE_INDEXES`.
  - tenant-mongoose: **fix** — `tenantIdPlugin` now scopes `bulkWrite()` (filters every update/replace/delete, stamps inserts and replacements, refuses changes to `tenantId` incl. update pipelines and `$rename`). Also fixes `insertMany(..., { lean: true })` on Mongoose 8 saving documents without `tenantId` (the hook received no arguments because it was declared with rest parameters).
  - tenant-core: `deleteTenant(idOrSlug, { deleteData: true })` also deletes the tenant's data. New framework-free hook `registerTenantDataCleaner()` (cleaners run inside the tenant's context, before the record is removed; a failing cleaner keeps the record). `deleteTenant` now returns `{ tenantId, deletedDocuments }`.
  - tenant-mongoose: every model using `tenantIdPlugin` is cleaned by `deleteData: true`; opt out per model with `{ deleteWithTenant: false }`. New `getTenantIdPluginModels()`.

### Patch Changes

- Updated dependencies [fcb267f]
- Updated dependencies [7ab8e6c]
  - @node-tenant/tenant-core@0.2.0
