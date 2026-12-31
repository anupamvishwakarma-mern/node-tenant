# @node-tenant/tenant-core

## 0.3.4

### Patch Changes

- Deleting a `schema` / `database` tenant with a database adapter needs `deleteData: true`.
- Without a database adapter, the slug of a deleted `schema` / `database` tenant stays taken until `releaseSlug()`.
- `createTenant({ baseDomain })` for the subdomain resolver; `pathResolver` reads `originalUrl`.
- SQL adapters: new option `tablePrefix`, and a clear error when a table of the app has the name of one of theirs.
- A dialect can save a migration and its record in one transaction (`runMigration(target, sql, record)`); `ensureControlTables(prefix)` and `prefixControlTables()` are new.

## 0.3.3

### Patch Changes

- **Security:** `canAccessResource()` returned `true`, also for `write`, when the tenant id was `undefined`, `null` or empty. It now returns `false`, and the built-in SQL and memory storages return nothing for an empty id.
- **Security:** ids, slugs and filter values that are not non-empty strings no longer reach a storage (new `guardStorage()`).
- **Security:** `updateTenant()` refuses to change the slug of a tenant with its own database or schema, can't change a tenant's id, and refuses an unknown strategy.
- Fix: an `async` `onNotFound` that rejected ended the Node process. The error now goes to `next(err)`.
- New: `subdomainResolver(storage, { baseDomain })` matches only `<slug>.<baseDomain>`.
- Sharing a resource again replaces the share, so one `unshareResource()` removes the access.
- `tenant.db().delete()` needs a filter (`{}` deletes all). SQL adapters refuse a second sort field and `skip`. `sort` takes `1` or `-1`, `limit` a number from 0.
- **Security:** `tenantCacheKey()` refuses objects, `null` and `undefined` (two users shared one key), and escapes `:`. The tenant context is frozen.
- `deleteTenant({ deleteData: true })` sets the tenant `inactive` first and cleans the adapter's rows again after removing the record.
- Loading the package with both `import` and `require` shares one context and one list of data cleaners.
- A failing plugin hook or event listener no longer fails a change that is already saved. `once()` no longer makes the next listener miss an event.
- `updateTenant()` and `createTenant()` refuse an unknown `status`, and `updateTenant()` refuses another `strategy`.
- Two `attachTenant()` calls at once can't both succeed (new optional `StorageAdapter.claimOrganization()`).

## 0.3.2

### Patch Changes

- Error messages now link to the docs with a full address you can open, for example `https://node-tenant.com/docs/database-support`.
- The npm page now links to the docs (node-tenant.com), the GitHub repository and the issue tracker.

## 0.3.1

### Patch Changes

- Fixes for production.

  `addTenant()` leaves no tenant behind when its schema or database cannot be created. `deleteTenant()` stops the tenant, drops its schema or database, then removes the record. It also removes domains, shares and relationships. `ensureTenant()` is safe under concurrency and creates a missing schema or database. The built-in resolvers accept a query string, capital letters and a port. The tenant stays known in the events of the request, so upload middleware such as multer works after `tenant.middleware()`. A tenant can never use the main database or schema. `migrate()` runs each file once when several servers start together. Share checks compare resource ids exactly. `tenant.db()` keeps working when another server deleted the tenant and created it again. The adapter contract suite has six new tests. `SqlDialect` has the new optional methods `isMissingTable`, `mainNames` and `migrationLock`.

  `adapter.scope()` throws when the filter has another tenant. New export `scopeFilter()` does this for your own adapter. In the memory adapter, an `undefined` filter value matches nothing.

## 0.3.0

### Minor Changes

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

- 7ab8e6c: Universal database support: one adapter contract, one setup pattern for every database.

  - tenant-core: new `TenantDBAdapter` contract (types only) with `capabilities`; `createTenant({ adapter })` checks the strategy at startup (`UnsupportedStrategyError`) and adds `tenant.db('<collection>')` (the common data API: insert / find / findOne / update / delete / count), `tenant.migrate()`, `tenant.migrateAll()`, `tenant.close()`. Without adapter or storage, the error lists the install command for each database. The old `storage` / `database` options still work.
  - tenant-core: new entry `@node-tenant/tenant-core/sql` (dialect-neutral SQL engine used by the SQL adapters) and `@node-tenant/tenant-core/testing` (`createMemoryAdapter()`, `defineAdapterContractTests()` — the shared contract suite).
  - tenant-core: `TenantManager` now provisions / deprovisions for the `schema` strategy too (was `database` only).
  - tenant-mongodb: `createMongoAdapter({ connection })`.
  - tenant-postgres: `createPostgresAdapter({ connection })` — tenantId, schema and database strategies + SQL migrations.
  - tenant-mysql: `createMysqlAdapter({ connection })` — tenantId and database strategies + SQL migrations ('schema' is rejected at startup).
  - tenant-sqlserver: `createSqlServerAdapter({ connection })` — tenantId, schema and database strategies + SQL migrations.
  - Security: the legacy `create*DatabaseAdapter` functions of postgres, mysql and sqlserver now validate the tenant slug before every SQL statement.
