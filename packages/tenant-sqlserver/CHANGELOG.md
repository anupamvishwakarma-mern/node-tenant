# @node-tenant/tenant-sqlserver

## 0.2.5

### Patch Changes

- New option `tablePrefix`. A table of yours with the same name (`users`, `audit_logs`, …) now gives a clear error instead of `column does not exist`.

## 0.2.4

### Patch Changes

- **Security:** an existing schema or database is not adopted by a new tenant (new option `adoptExisting`), and another tenant's is never dropped. New ones carry an owner mark.
- A schema tenant with procedures, functions, types, sequences or synonyms can be deleted.
- The old `createSQLServerDatabaseAdapter()` refuses `dbo`, `guest`, `sys`, `information_schema` and `db_*` schemas.
- Connection string options ignore case, and `instanceName`, `domain`, timeouts, pool size and more are passed on. An `encrypt` or `trustServerCertificate` value other than true / false is an error.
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

- Two servers can create the same tenant database at the same time, and a migration file runs once when two servers migrate together. A tenant can never use the main database or schema. A schema or database that exists needs no `CREATE` rights. Migrations, and creating or dropping a tenant database, have no time limit; before, `mssql` stopped them after 15 seconds. `limit: 0` returns no rows instead of an error. In the old `createSQLServerDatabaseAdapter()`, `database` tenants without `getTenantPool` now use their own database; before, `migrateTenant()`, `seedTenant()` and `switchTenant()` used the admin database. `migrateTenant()` works for `schema` tenants, and `deleteTenantDatabase()` removes a schema that has tables.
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
