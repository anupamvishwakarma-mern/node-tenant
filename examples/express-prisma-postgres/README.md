# Example — Express + Prisma + PostgreSQL

Uses `@node-tenant/tenant-prisma` (filters every query by tenant) and `@node-tenant/tenant-storage-prisma` (saves the list of tenants).
Prisma 7? See [Prisma 5, 6 and 7](../../packages/tenant-prisma/README.md#prisma-5-6-and-7).

Same app as the MongoDB quick start, but with Prisma and PostgreSQL. Files: `prisma/schema.prisma`, `db.js`, `tenant.js`, `server.js`.

```bash
# .env
DATABASE_URL="postgresql://USER:PASSWORD@localhost:5432/my_tenant_app"
```

```bash
pnpm install
pnpm --filter example-express-prisma-postgres db:push   # creates the tables
pnpm --filter example-express-prisma-postgres start
```

```bash
curl -X POST http://localhost:3000/tenants -H "content-type: application/json" -d '{"name":"Acme Corp","slug":"acme"}'
curl -X POST http://acme.localhost:3000/users -H "content-type: application/json" -d '{"name":"Rahul","email":"rahul@acme.com"}'
curl http://acme.localhost:3000/users     # → [{"name":"Rahul","email":"rahul@acme.com"}]
curl http://globex.localhost:3000/users   # → 401 (globex not created) — create it, then → []
```

**Verification status:** every import in these files is checked to exist (`packages/tenant-prisma` test `example-imports`).
The tenant-prisma scoping is tested on a real Prisma client (SQLite and PostgreSQL 16). This example was run end-to-end on
PostgreSQL 16: every `curl` answer above is the real response, and `tenant.deleteTenant('acme', { deleteData: true })`
removed Acme's users and the tenant while keeping Globex and the audit logs.
