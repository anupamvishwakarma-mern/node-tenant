# @node-tenant/tenant-express

## 0.1.7

### Patch Changes

- Requires `tenant-core` 0.3.4. No change to this package's own code.

## 0.1.6

### Patch Changes

- Requires `tenant-core` 0.3.3 (security fixes). An `async` `onNotFound` that rejects now goes to `next(err)` instead of ending the process.
- Updated dependencies
  - @node-tenant/tenant-core@0.3.3

## 0.1.5

### Patch Changes

- The npm page now links to the docs (node-tenant.com), the GitHub repository and the issue tracker.
- Updated dependencies
- Updated dependencies
  - @node-tenant/tenant-core@0.3.2

## 0.1.4

### Patch Changes

- Updated dependencies [a772f0b]
  - @node-tenant/tenant-core@0.3.0

## 0.1.3

### Patch Changes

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

- Updated dependencies [fcb267f]
- Updated dependencies [7ab8e6c]
  - @node-tenant/tenant-core@0.2.0
