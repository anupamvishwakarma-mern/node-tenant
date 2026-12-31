# @node-tenant/tenant-prisma

## 0.3.3

### Patch Changes

- Requires `tenant-core` 0.3.4. No change to this package's own code.

## 0.3.2

### Patch Changes

- **Security:** with the `schema` strategy, the slugs `public`, `information_schema` and `pg_…` are refused (without `schemaPrefix`, `public` read the shared tables).
- **Security:** a new tenant with an earlier tenant's slug no longer gets that tenant's cached client, and is refused unless `allowSlugReuse` is set.
- `deleteTenant({ deleteData: true })` fails when no scoped client exists, instead of deleting nothing. For `schema` / `database` tenants it warns that the data stays.
- `createTenantIdClient()` returns the same client for the same Prisma instance and options.
- New: option `maxClients` and `disconnectTenantPrisma()`.
- The README pins the Prisma version in the install commands.
- Updated dependencies
  - @node-tenant/tenant-core@0.3.3

## 0.3.1

### Patch Changes

- The npm page now links to the docs (node-tenant.com), the GitHub repository and the issue tracker.
- Updated dependencies
- Updated dependencies
  - @node-tenant/tenant-core@0.3.2

## 0.3.0

### Minor Changes

- **Security fix.** Relations no longer cross tenants. A foreign key written as a plain column must belong to the current tenant, `include` / `select` / `_count` return only its rows, and nested writes through a model without `tenantId` are checked. `updateManyAndReturn` is filtered. Inside `$transaction(async (tx) => ...)`, `connect` accepts rows created in the same transaction. A query on a model without `tenantId` now needs a tenant context when it touches tenant rows. A row cannot move to another tenant through the relation that owns `tenantId`. Compound keys, one-to-one links, cursors, sorting, nested filters and the fluent API are checked too. `findRaw` and `aggregateRaw` are refused. Schemas with composite types or views work.

  **A filter on another tenant's id throws.** Before, the value was replaced by the current tenant, so `deleteMany({ where: { tenantId: otherId } })` deleted the current tenant's own data. A filter on the current tenant still works.

  This is a minor version because some queries that ran before now throw.

### Patch Changes

- Updated dependencies
  - @node-tenant/tenant-core@0.3.1

## 0.2.1

### Patch Changes

- Updated dependencies [a772f0b]
  - @node-tenant/tenant-core@0.3.0

## 0.2.0

### Minor Changes

- First release of the Prisma packages (no longer a preview).

  - `@node-tenant/tenant-prisma`: every Prisma query is limited to the current tenant (`createTenantIdClient`), plus `useTenantPrisma` for the schema and database strategies. Tested on SQLite and PostgreSQL 16 with Prisma 5, 6 and 7.
  - `@node-tenant/tenant-storage-prisma`: saves the list of tenants with Prisma (`createPrismaStorage`). Tested on PostgreSQL 16.
  - `@prisma/client` peer range is `>=5.0.0 <8` for both packages (the tested majors).

### Patch Changes

- e4afd8d: `deleteTenant(id, { deleteData: true })` now works on Prisma 7. Prisma 7 does not say which side of a relation holds the foreign key, so a parent table could be deleted before its child and fail. The cleaner now retries a table that fails with a foreign-key error (P2003) after the others. Tested on Prisma 5.22, 6.19 and 7.10; `@prisma/client` peer range is now `>=5.0.0 <8`.

## 0.1.1

### Patch Changes

- Updated dependencies [fcb267f]
- Updated dependencies [7ab8e6c]
  - @node-tenant/tenant-core@0.2.0
