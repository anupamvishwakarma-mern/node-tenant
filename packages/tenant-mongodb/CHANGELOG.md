# @node-tenant/tenant-mongodb

## 0.2.5

### Patch Changes

- Requires `tenant-core` 0.3.4. No change to this package's own code.

## 0.2.4

### Patch Changes

- `find()`: `sort` takes `1` or `-1` and `limit` a number from 0; anything else is an error.
- **Security:** with a database per tenant (`createMongoDBDatabaseAdapter`), a tenant can no longer use or drop the database that holds the tenant list. New option `controlDatabase`. The docs now call it `tenant-control`.
- **Security:** `tenant.db()` filter values must be plain values, and a caller's `_id` is ignored.
- `delete()` needs a filter (`{}` deletes all). A second sort field or an unknown `find()` option is an error, and reads no longer create collections.
- Updated dependencies
  - @node-tenant/tenant-core@0.3.3
  - @node-tenant/tenant-storage-mongodb@0.2.4

## 0.2.3

### Patch Changes

- The npm page now links to the docs (node-tenant.com), the GitHub repository and the issue tracker.
- Updated dependencies
- Updated dependencies
  - @node-tenant/tenant-core@0.3.2
  - @node-tenant/tenant-storage-mongodb@0.2.3

## 0.2.2

### Patch Changes

- The adapter connects again when MongoDB was down at startup. An `undefined` filter value in `tenant.db()` matches nothing, as in the SQL packages. Before, `delete({ email: undefined })` deleted every document of the tenant without an `email`. A deleted tenant's database does not come back when requests on the same server are still running. A tenant can never use the main database. An existing `tenantId` index with another name is accepted. `limit: 0` returns nothing. `adapter.scope()` throws when the filter has another tenant.
- Updated dependencies
- Updated dependencies
  - @node-tenant/tenant-core@0.3.1
  - @node-tenant/tenant-storage-mongodb@0.2.2

## 0.2.1

### Patch Changes

- Updated dependencies [a772f0b]
  - @node-tenant/tenant-core@0.3.0
  - @node-tenant/tenant-storage-mongodb@0.2.1

## 0.2.0

### Minor Changes

- 7ab8e6c: Universal database support: one adapter contract, one setup pattern for every database.

  - tenant-core: new `TenantDBAdapter` contract (types only) with `capabilities`; `createTenant({ adapter })` checks the strategy at startup (`UnsupportedStrategyError`) and adds `tenant.db('<collection>')` (the common data API: insert / find / findOne / update / delete / count), `tenant.migrate()`, `tenant.migrateAll()`, `tenant.close()`. Without adapter or storage, the error lists the install command for each database. The old `storage` / `database` options still work.
  - tenant-core: new entry `@node-tenant/tenant-core/sql` (dialect-neutral SQL engine used by the SQL adapters) and `@node-tenant/tenant-core/testing` (`createMemoryAdapter()`, `defineAdapterContractTests()` — the shared contract suite).
  - tenant-core: `TenantManager` now provisions / deprovisions for the `schema` strategy too (was `database` only).
  - tenant-mongodb: `createMongoAdapter({ connection })`.
  - tenant-postgres: `createPostgresAdapter({ connection })` — tenantId, schema and database strategies + SQL migrations.
  - tenant-mysql: `createMysqlAdapter({ connection })` — tenantId and database strategies + SQL migrations ('schema' is rejected at startup).
  - tenant-sqlserver: `createSqlServerAdapter({ connection })` — tenantId, schema and database strategies + SQL migrations.
  - Security: the legacy `create*DatabaseAdapter` functions of postgres, mysql and sqlserver now validate the tenant slug before every SQL statement.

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
  - @node-tenant/tenant-storage-mongodb@0.2.0
