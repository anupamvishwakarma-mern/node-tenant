# @node-tenant/tenant-mysql

## 0.2.5

### Patch Changes

- New option `tablePrefix`. A table of yours with the same name (`users`, `audit_logs`, …) now gives a clear error instead of `column does not exist`.

## 0.2.4

### Patch Changes

- Security fixes: an object passed as a value can no longer act as SQL (`stringifyObjects`), a database that already exists is not adopted (new option `adoptExisting`), and another tenant's database is never dropped.
- `mysql2` 3.17.0 or later is required. Tenant pools close idle connections; new option `pool`. `deleteTenant` stops waiting for an open transaction after 30 s.
- Updated dependencies
  - @node-tenant/tenant-core@0.3.3

## 0.2.3

### Patch Changes

- Error messages now link to the docs with a full address you can open, for example `https://node-tenant.com/docs/database-support`.
- The npm page now links to the docs (node-tenant.com), the GitHub repository and the issue tracker.
- Updated dependencies
- Updated dependencies
  - @node-tenant/tenant-core@0.3.2

## 0.2.2

### Patch Changes

- `switchTenant()`, `migrateTenant()` and `seedTenant()` of `createMySQLDatabaseAdapter()` now work on MySQL. Before, they failed with "This command is not supported in the prepared statement protocol yet". Without `getTenantPool`, a released tenant connection is closed, so the admin pool never hands out a connection that still points at a tenant.

  Each migration file runs once when several servers migrate together. A tenant can never use the main database. A database that exists needs no `CREATE` right.

- Updated dependencies
  - @node-tenant/tenant-core@0.3.1

## 0.2.1

### Patch Changes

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
