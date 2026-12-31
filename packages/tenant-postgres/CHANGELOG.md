# @node-tenant/tenant-postgres

## 0.2.5

### Patch Changes

- Connections that can't be opened fail after 30 seconds instead of waiting forever.
- A migration and its record are saved in one transaction. Files that can't run in one (such as `CREATE INDEX CONCURRENTLY`) run as before.
- New option `tablePrefix`. A table of yours with the same name (`users`, `audit_logs`, …) now gives a clear error instead of `column does not exist`.

## 0.2.4

### Patch Changes

- Security fixes for schema and database tenants: `?options=` in the connection string no longer replaces the tenant's `search_path`, a connection that is not in the tenant's schema is refused, an existing schema or database is not adopted (new option `adoptExisting`), another tenant's is never dropped, and the old adapter refuses `public` and `pg_*`.
- `pg` 8.3.0 or later is required. New options `pool` and `extensionsSchema`.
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

- A connection closed by the server (restart, failover) no longer stops the Node.js process. In the old `createPostgresDatabaseAdapter()` (security): `switchTenant()`, `migrateTenant()` and `seedTenant()` no longer leave the shared pool on the tenant's schema, and a `database` tenant without `getTenantPool` throws instead of using the main database. Each migration file runs once when several servers migrate together. A tenant can never use the main database or schema. A schema or database that exists needs no `CREATE` right.
- Updated dependencies
  - @node-tenant/tenant-core@0.3.1

## 0.2.1

### Patch Changes

- 59e7ab9: Deleting a `database`-strategy tenant (`deleteTenant(id, { deleteData: true })`) could crash the process with an unhandled `terminating connection due to administrator command` error (code `57P01`). pg-pool's `end()` returns before its connections have closed, so `DROP DATABASE … WITH (FORCE)` could kill them mid-close and the pool re-emitted the error with nobody listening. The adapter now waits until every connection of a pool has closed before dropping its database (and in `close()`), and ignores errors from a pool that is shutting down.
- Updated dependencies [a772f0b]
  - @node-tenant/tenant-core@0.3.0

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

- Updated dependencies [fcb267f]
- Updated dependencies [7ab8e6c]
  - @node-tenant/tenant-core@0.2.0
