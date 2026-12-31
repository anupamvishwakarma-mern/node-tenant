# @node-tenant/tenant-storage-prisma

## 0.2.5

### Patch Changes

- Requires `tenant-core` 0.3.4. No change to this package's own code.

## 0.2.4

### Patch Changes

- Two `attachTenant()` calls at once can't put a tenant in two organizations (`claimOrganization()`).
- **Security:** an empty or non-text tenant id returns nothing (shares, relationships, audit logs), and objects are refused as ids.
- **Security:** `updateTenant()` changes only `name`, `slug`, `status`, `config`, `metadata` and `organizationId`; slugs match exactly.
- `createPrismaStorage()` accepts clients made with `$extends()` or the `prisma-client` generator. A duplicate slug on update is a clear error.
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

- Domains are saved and found in lower case.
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

- e4afd8d: Fixes found by the new PostgreSQL tests:

  - **A tenant can now be deleted.** `addTenant()` writes an audit log, and the `AuditLog` foreign key blocked `deleteTenant()` for every tenant. Audit logs now keep their `tenantId` as a plain column (history stays after the tenant is gone, same as MongoDB). Domains, relationships and resource shares are deleted with their tenant (`onDelete: Cascade`). **Schema change:** update your copy of `schema.prisma` and run `prisma db push` / a migration.
  - A duplicate slug or domain (e.g. two requests at the same time) now gives `Tenant slug "x" already exists` / `Domain "x" already exists` instead of Prisma's raw P2002 error.
  - `@node-tenant/tenant-core` dependency is now `workspace:^`; added `typecheck` and Postgres tests (`TENANT_TEST_PG_URL`).

## 0.1.3

### Patch Changes

- Updated dependencies [fcb267f]
- Updated dependencies [7ab8e6c]
  - @node-tenant/tenant-core@0.2.0
