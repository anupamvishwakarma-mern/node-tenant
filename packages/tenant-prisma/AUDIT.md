# Security audit — `@node-tenant/tenant-prisma` (known issue #3)

**Date:** 2026-11-29 · **Version audited:** 0.1.0 (`src/index.ts`, 132 lines) · **Status:** OPTIONAL package, "coming soon"
**Proof:** `src/__tests__/audit.test.ts` — one test per gap (`it.fails`), each verified to fail on its security assertion, not on a crash.

> **UPDATE 2026-11-29 — all 13 gaps are closed** (rewrite, test-first). See "Fix status" at the end. The package stays "coming soon" until real-PostgreSQL tests exist for the schema/database strategies.

## Verdict

**Not safe to release.** One tenant can read, change and delete another tenant's rows in the `tenantId` strategy. The `schema` strategy can run a query in the wrong tenant's schema under load. The `database` strategy does no isolation at all.

13 gaps (8 critical). The fix is a rewrite of the scoping layer, not a patch.

## What works today

- `findMany`, `findFirst`, `count`, `aggregate`, `groupBy` add `tenantId` to `where`.
- `create` and `createMany` add `tenantId` to `data`.
- Calling `useTenantPrisma()` outside a tenant context throws (fails closed).

## Findings

| # | Severity | Strategy | Gap | Where |
|---|---|---|---|---|
| 1 | **Critical** | tenantId | Caller's `where.tenantId` overrides the tenant's — `findMany({ where: { tenantId: 'B' } })` reads tenant B | `src/index.ts:66` (`{ tenantId, ...opts.where }` — spread order) |
| 2 | **Critical** | tenantId | `findUnique`, `findUniqueOrThrow`, `findFirstOrThrow` not scoped → read any row by id | `src/index.ts:61` (method list), `:91` passthrough |
| 3 | **Critical** | tenantId | Caller's `data.tenantId` overrides on `create` / `createMany` → write into tenant B | `src/index.ts:76`, `:85` |
| 4 | High | tenantId | `createManyAndReturn` (Prisma 5.14+) not scoped | `src/index.ts:91` passthrough |
| 5 | **Critical** | tenantId | `update`, `updateMany`, `delete`, `deleteMany` not scoped → change / delete any tenant's rows | `src/index.ts:91` passthrough |
| 6 | **Critical** | tenantId | `upsert` not scoped (neither `where` nor `create`) | `src/index.ts:91` passthrough |
| 7 | High | tenantId | `update` can move a row to another tenant (`data.tenantId` not guarded) | missing guard |
| 8 | High | tenantId | Nested writes (`posts: { create: [...] }`, `connect`, `connectOrCreate`) — children get no `tenantId`; `connect` can attach another tenant's row | missing |
| 9 | High | tenantId | Interactive `$transaction(async (tx) => …)` gives an **unscoped** `tx` client | `$transaction` not wrapped |
| 10 | **Critical** | schema | `SET search_path` and the query are two separate calls → they can use **different pooled connections**. Under concurrency tenant A's query ran in tenant B's schema (simulated LIFO pool) | `src/index.ts:109`, `:123` |
| 11 | High | schema | `schemaPrefix` goes into SQL unvalidated (`SET search_path TO "${schema}"`) — SQL injection via config | `src/index.ts:103` |
| 12 | Medium | schema | `$queryRawUnsafe` / `$executeRawUnsafe` skip `SET search_path` | `src/index.ts:107` |
| 13 | **Critical** | database | Returns the shared client unchanged → every tenant uses the same database, silently | `src/index.ts:41-44` |

Also (not security):
- `package.json` depends on `@node-tenant/tenant-core` `^0.1.2` from the npm **registry**, not `workspace:^` — local core changes (slug validation, data cleaners) are not used by this package.
- Models without a `tenantId` column (global tables) get `tenantId` injected → Prisma validation error. Needs an allow/deny list of models.
- Raw SQL (`$queryRaw`) is never scoped. Expected, but must be documented.
- No `typecheck` script; no tests existed before this audit.

## Recommended fix (design)

1. **`tenantId` strategy → Prisma Client Extension (`$extends({ query: { $allModels: { $allOperations } } })`)** instead of a `Proxy`. Extensions see every operation (including `findUnique*`, `upsert`, `createManyAndReturn`) and also apply to clients used in interactive transactions.
   - Reads/updates/deletes: `args.where = { ...args.where, tenantId }` — **tenant last**, so it always wins (fixes 1, 2, 5).
   - Creates: stamp `tenantId` last; throw if the caller passed a different one (fixes 3, 4, 6, 7).
   - Nested writes: walk `data` for `create` / `createMany` / `connectOrCreate` and stamp children; refuse `connect` unless the target model is tenant-scoped and verified (fixes 8).
   - Option `models: { include?: string[]; exclude?: string[] }` for global tables.
   - Register a `registerTenantDataCleaner()` for `deleteTenant(id, { deleteData: true })`, like tenant-mongoose.
2. **`schema` strategy** → run `SET LOCAL search_path` **and** the query inside one `$transaction` (same connection), or one cached `PrismaClient` per tenant with `?schema=<slug>` in the URL. Validate the final schema name with `assertValidTenantSlug` (fixes 10, 11, 12).
3. **`database` strategy** → require a `getClient(slug)` factory (cached client per tenant database, slug validated); throw if missing instead of returning the shared client (fixes 13).
4. Switch the core dependency to `workspace:^`; add `typecheck`; turn every `it.fails` in `audit.test.ts` into `it`; add real-database integration tests (PostgreSQL) gated by an env var, like the MongoDB packages.

**Effort:** medium-large (the scoping layer is a rewrite). Do it test-first: flip one `it.fails` to `it`, make it pass, repeat.

## Docs impact

The Roadmap page already marks tenant-prisma "coming soon / not ready". Keep it there until all 13 gaps are closed. Do not publish a new version before then.

## Fix status (2026-11-29)

| Gaps | Fix | Proof |
|---|---|---|
| 1–9 (tenantId) | `src/tenant-id.ts`: `createTenantIdClient()` = Prisma Client Extension (`$extends` + `$allOperations`). Tenant always wins in `where`; creates stamped, foreign `tenantId` refused; `findUnique*`, `upsert`, `createManyAndReturn` scoped; nested `create/createMany/upsert/update` stamped or guarded; nested `connect/set/connectOrCreate` to another tenant's row refused; `tx` in interactive transactions is scoped; global models (no `tenantId` column, or `exclude`) untouched; client refused if no model has the field (typo guard); `deleteTenant({ deleteData: true })` cleaner deletes child tables first | `src/__tests__/tenant-id.sqlite.test.ts` — **real Prisma 5.22 client on SQLite**, 16 tests |
| 10–12 (schema) | No more `SET search_path` on a shared pool. `useTenantPrisma()` returns a per-tenant client from `options.getClient(schemaName)` (cached). Schema name `prefix_slug` validated (`^[a-z0-9_]+$`, max 63) before use. Raw SQL runs on the tenant's own client | `src/__tests__/audit.test.ts` (fakes) |
| 13 (database) | `useTenantPrisma()` throws without `options.getClient(slug)`; never returns the shared client | `src/__tests__/audit.test.ts` (fakes) |
| hygiene | core dep `workspace:^`; `typecheck` script; `pretest` generates the SQLite test client (`test/schema.prisma`) | `pnpm --filter @node-tenant/tenant-prisma test` → 41/41 |
| control tables | tenant-storage-prisma tables (`Tenant`, `TenantDomain`, `AuditLog`, …) are never scoped or deleted, even with a `tenantId` column (`CONTROL_LAYER_MODELS`) | `tenant-id.sqlite.test.ts` |

**Still open before release** (`[!]` needs a PostgreSQL test URL from the maintainer):
- Real-PostgreSQL integration tests for `schema` (`?schema=` per client) and `database` strategies.
- ~~A README + docs page in the style guide~~ — done 2026-11-29 (`README.md`, docs `/docs/tenant-prisma` preview, `examples/express-prisma-postgres`). Still open: an example `getClient` with a client-count limit (each tenant client has its own pool).
- `tenant-storage-prisma` (the tenant list in SQL) is unaudited and uses `Json` columns (not testable on SQLite with Prisma 5) — audit it together with the PostgreSQL tests.
- Known limitation: if the tenant column is itself a relation FK (`tenant Tenant @relation(fields: [tenantId])`), stamping the scalar in a "checked" create input fails — use the unchecked form or keep `tenantId` a plain column.
