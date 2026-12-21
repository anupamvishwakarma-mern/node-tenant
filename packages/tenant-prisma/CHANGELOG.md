# @node-tenant/tenant-prisma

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
