---
"@node-tenant/tenant-storage-prisma": patch
---

Fixes found by the new PostgreSQL tests:

- **A tenant can now be deleted.** `addTenant()` writes an audit log, and the `AuditLog` foreign key blocked `deleteTenant()` for every tenant. Audit logs now keep their `tenantId` as a plain column (history stays after the tenant is gone, same as MongoDB). Domains, relationships and resource shares are deleted with their tenant (`onDelete: Cascade`). **Schema change:** update your copy of `schema.prisma` and run `prisma db push` / a migration.
- A duplicate slug or domain (e.g. two requests at the same time) now gives `Tenant slug "x" already exists` / `Domain "x" already exists` instead of Prisma's raw P2002 error.
- `@node-tenant/tenant-core` dependency is now `workspace:^`; added `typecheck` and Postgres tests (`TENANT_TEST_PG_URL`).
