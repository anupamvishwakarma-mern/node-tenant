# process.md — HOW to work on this repo

> Read this once. Then read [`progress.md`](progress.md) **every** session, before touching anything.

## 1. Project overview

`@node-tenant/tenant` is a multi-tenant toolkit for Node.js: one app, many customers, each customer's data kept apart.
It finds the tenant of each request (`AsyncLocalStorage`) and scopes every database query to that tenant.
Focus: a 5-minute beginner path (Express + MongoDB), and since phase 2 the SAME setup pattern on MongoDB, PostgreSQL, MySQL and SQL Server (one `TenantDBAdapter` contract, one factory per database).

```
packages/            21 npm packages (@node-tenant/*) — categories in §2
docs/                Next.js 16 docs site (App Router, Tailwind 4). Read docs/AGENTS.md first.
  src/content/       ALL docs code samples (snippets.ts) + generated quick start
examples/
  express-mongodb-mongoose/   THE quick start (db.js, models.js, tenant.js, server.js) + e2e test
  express-any-database/       Same app.js on any database; tenant.js vs tenant.postgres.js differ in 2 lines (switching test);
                              org-admin.js = organization-admin switching routes (test/org-admin.test.js, real MongoDB)
  express-prisma-postgres/    Express + Prisma + PostgreSQL (tenant-prisma + tenant-storage-prisma)
scripts/             build-readme.mjs, check-doc-snippets.mjs, verify-doc-outputs.mjs, test-adapters.mjs, README.template.md
docker-compose.test.yml  Test databases (mongo 57017, postgres 55432, mysql 53306, SQL Server 51433)
.github/workflows/adapters.yml  CI: contract suite for every adapter against real databases
.changeset/          Changesets (versioning + changelogs)
process.md           HOW to work (this file)
progress.md          WHERE we are (RESUME HERE, checklist, session log)
publish-all.ps1      Publishes the 10 released packages only (pnpm publish)
packageinstallation.md  Release guide (maintainer)
```

## 2. Package categories

| Category | Packages | Rule |
|---|---|---|
| **REQUIRED** (active) | `tenant-core`, `tenant-express`, `tenant-mongoose`, `tenant-mongodb`, `tenant-storage-mongodb` | Work here. Tests + docs must be perfect. |
| **DATABASE ADAPTERS** (released from 0.2.0, 2026-12-01) | `tenant-postgres`, `tenant-mysql`, `tenant-sqlserver` (+ `createMongoAdapter` in `tenant-mongodb`) | Implement `TenantDBAdapter`, pass the shared contract suite on a real database. In `publish-all.ps1` / `pnpm release`. |
| **PRISMA** (released from 0.2.0) | `tenant-prisma`, `tenant-storage-prisma` | Same bar as REQUIRED: tests (SQLite + real PostgreSQL, Prisma 5/6/7) + verified docs. In `publish-all.ps1` / `pnpm release`. `@prisma/client` peer range `>=5.0.0 <8` = only tested majors. |
| **OPTIONAL** (coming soon) | `tenant-nestjs`, `tenant-next`, `tenant-cli` | "Coming soon" in docs. Don't promote or publish until they meet the REQUIRED bar. `tenant-next` has tested org-switch helpers (`switchTenantCookie`, `withSwitchedTenant`, `tenantCacheKey`) and depends on `workspace:^` core. |
| **DELAYED** (do not touch) | `tenant-fastify`, `tenant-typeorm`, `tenant-storage-typeorm`, `tenant-sequelize`, `tenant-storage-sequelize`, `tenant-organizations`, `tenant-relations` | No edits, no docs, no publishing. `tenant-organizations` stays on the roadmap ("revisit only if billing / invites / SSO grow"): organizations + org admins live in **tenant-core** (§3c). |
| **FLAGSHIP — BETA** (`0.1.0-beta.x` on the npm `beta` tag, published by the maintainer) | `tenant-ai` | Phases 1–6 built + tested on 5 databases. ONE package, npm name `@node-tenant/ai` (folder `packages/tenant-ai`), with subpath exports `/openai`, `/anthropic`, `/gemini`, `/mcp` (the separate `tenant-ai-*` packages were merged in on 2026-12-10 and never published). Docs site keeps it "Coming soon" until the maintainer releases it. Follow §8; every phase gated by S1–S13. No provider SDK in the core entry or the converters, ever; only `/mcp` uses `@modelcontextprotocol/sdk` (optional peer). Not in `publish-all.ps1` / `pnpm release`. |

## 3. Coding rules

- **TypeScript 5.4+**, strict (`tsconfig.base.json`: `strict`, `noUncheckedIndexedAccess`, `noPropertyAccessFromIndexSignature`, NodeNext).
- **tsup** → ESM (`dist/index.js`) + CJS (`dist/index.cjs`) + types (`dist/index.d.ts`). Entry `src/index.ts`.
- **Every published package has `"prepublishOnly": "pnpm run build"`** (maintainer rule, 2026-12-23), so `pnpm publish` always ships a fresh `dist`, never an old build. Add it to a new package before its first publish.
- **Mongoose hooks that need arguments must declare them** (`function (a0, a1, a2)`), never `(...args)`: Mongoose 8's Kareem passes arguments based on `fn.length`.
- **No `require()` in source** (packages are `"type": "module"`; a dynamic `require` crashes the ESM build). For an *optional* peer, use `await import(name)` with the name in a variable (see `mongooseStorage()`).
- **Vitest**, tests in `src/__tests__/*.test.ts`. Every package has `test` and `typecheck` scripts.
  - Test OUTPUT never goes to git: the root `.gitignore` lists it (`test/generated*`, `test/*.db`, doc-verify files). The Prisma packages' `posttest` deletes the test databases; generated Prisma clients stay because `typecheck` needs them (`pnpm clean:test` removes everything). Never delete or ignore test SOURCE files.
  - Unit tests need no database: use fakes (`tenant-storage-mongodb/src/__tests__/fake-db.ts`) or `bufferCommands=false` (`tenant-mongoose/src/__tests__/tenant-id-plugin.test.ts`).
  - Real-database tests are opt-in: `describe.skipIf(!process.env.TENANT_TEST_MONGO_URI)`, throwaway DB name, dropped in `afterAll`.
- **Changesets** for every user-visible change (`.changeset/*.md`). Publishing is the maintainer's call — never publish from an AI session. Release with `pnpm release` or `publish-all.ps1` — both publish ONLY the 10 released packages (5 REQUIRED + 2 PRISMA + 3 SQL adapters). Never run `changeset publish` or `pnpm -r publish` directly (they publish every scaffold).
- **Every version update is written on the docs website (maintainer rule, 2026-12-22).** When a package changes and its version goes up, the website MUST say so: update every page in `docs/src/` that the change affects (`docs/src/content/packages/<name>/*.md`, including Upgrading in `troubleshooting.md`, and the package page) in the same change, and add the release to `docs/src/content/changelog.ts` as soon as it is on npm. A release without its docs update is not done.
- **Versions move together.** In `0.x`, `^0.2.0` does NOT accept `0.3.0`. So when `tenant-core` gets a new minor version, every released package that depends on it MUST be republished (changesets gives each a patch bump: "Updated dependencies"). Otherwise users get two copies of tenant-core, each with its own tenant context, and the tenant is lost between them.
- **Three lists stay in step:** `publish-all.ps1` `$packages`, the root `release` script filters, and `ignore` in `.changeset/config.json` (= every package that is NOT released: OPTIONAL + DELAYED + tenant-ai). When a package is released for the first time: remove it from `ignore`, add it to the other two. Check with `pnpm changeset status --verbose` before `pnpm changeset version`.
- **Prisma** (`tenant-prisma`): tests use a real Prisma client on SQLite (`test/schema.prisma`, generated by `pretest`). Prisma scoping must use Client Extensions (`$extends`), never a `Proxy`.
- **pnpm workspaces + Turborepo**.
- **Dependencies**: every package depends only on `@node-tenant/tenant-core` (exception: a database package may depend on its own database's storage package, e.g. `tenant-mongodb` → `tenant-storage-mongodb`), as `"workspace:^"` (pnpm rewrites it on publish — never use plain `npm publish`). Frameworks / ORMs / drivers (`express`, `mongoose`, `mongodb`) are **peerDependencies** (optional ones get `peerDependenciesMeta`), plus devDependencies for tests.
- `tenant-core` must stay framework-free: `tenant.middleware()` is connect-style and uses only `res.statusCode / setHeader / end`.
- **Tenant slugs** go through `assertValidTenantSlug()` before any DB name, schema name or SQL string (`^[a-z0-9_]+$`, max 50).

## 3b. Database adapters (phase 2 design rules)

**The contract.** `TenantDBAdapter` (`packages/tenant-core/src/adapter.ts`, types only) = `storage` (the tenant list, same as `StorageAdapter`) + `scope(query, tenantId)` + `switchTo(tenant)` + `provision/deprovision` + `collection(name)` (the common data API behind `tenant.db()`) + `deleteTenantData` + `migrate/migrateAll` + `close` + **`capabilities`** `{ tenantId, schema, database, migrations: true | false | 'external' }` (+ `unsupportedReason`).

**Rules**
- tenant-core never imports a driver. A test enforces it (`adapter-contract-types.test.ts`).
- One factory per database, same shape: `create<Name>Adapter({ connection, dbPrefix?, migrationsFolder? })`. Connect lazily (constructing an adapter must not open a connection).
- `createTenant({ adapter })` checks `capabilities` **at startup** (`assertAdapterSupports`) and throws `UnsupportedStrategyError` with the reason and the allowed strategies. Never fail at query time.
- Every name built from a slug goes through `assertValidTenantSlug` / `assertSafeSqlName` BEFORE any SQL — also in the legacy `create*DatabaseAdapter` functions.
- Data API semantics are defined by the contract suite: type-strict equality filters (`10` ≠ `"10"`), `null` matches missing or null, numeric sort for numbers, insertion order by default, `update`/`delete` return the number of matching documents, `id` and `tenantId` are reserved field names, collection names `^[a-z][a-z0-9_]{0,62}$`.
- SQL adapters: implement only a `SqlDialect` and call `createSqlAdapter(dialect, options)` from `@node-tenant/tenant-core/sql`. The engine owns storage, the data API (JSON documents: `seq`, `id`, `tenant_id`, `data`), strategy routing and migrations (`_tenant_migrations`). Use schema-qualified table names — never a shared connection with a tenant's search path. `switchTo()` returns a pool, never a client the caller must release.
- Entry points that import core's runtime values from another entry (`testing.ts`, `sql.ts`) import them by the package's OWN name (`@node-tenant/tenant-core`, kept external in tsup) — otherwise classes are duplicated and `instanceof` breaks.

### How to add a new database adapter (recipe)

1. **Implement `TenantDBAdapter`.** SQL database → write a `SqlDialect` (driver, `qi`, `param`, `limit`, `forUpdate`, JSON operators with type-strict equality, DDL with a lock, `isUniqueViolation`) and wrap it with `createSqlAdapter`. Other databases → implement the interface directly (see `tenant-mongodb/src/adapter.ts`).
2. **Export `create<Name>Adapter({ connection, dbPrefix?, migrationsFolder? })`** from the package; keep any old exports working (mark them "advanced / manual wiring").
3. **Declare `capabilities` honestly** and give an `unsupportedReason` for anything set to false.
4. **Pass the contract suite** on a real database: add `src/__tests__/contract.test.ts` calling `defineAdapterContractTests({ describe, it, expect, beforeAll, afterAll }, { name, createAdapter, skip: !URL, migrationsFolder, verifyMigration })` with a per-run database; add a portable `test/migrations/001_contract_notes.sql`; add the service to `docker-compose.test.yml` and `.github/workflows/adapters.yml`, the env var to `scripts/test-adapters.mjs`, and the package to `ADAPTER_PACKAGES` in `tenant-core/src/setup.ts`.
5. **Docs**: add a row to the Database Support table (`docs/src/app/docs/database-support/page.tsx` + README template), an install line and a `capsX` `@snippet js adapter-run` snippet in `snippets.ts`, and a README whose output blocks are copies of verified snippets. Run `verify-doc-outputs.mjs`.

## 3c. Organizations and organization admins (design rules)

**What exists (tenant-core).** `Organization` + `Tenant.organizationId`; `TenantManager`: `create/get/update/delete/listOrganizations`, `getOrganizationBySlug`, `getTenantsForOrg`, `attachTenant`, `detachTenant`; events `organization.*`; `createTenant({ orgAccess })` → `listMyTenants`, `switchTenant`, `verifySwitch`, `orgAdminMiddleware`; `tenantCacheKey()`; `ctx.orgAdmin`. Code: `manager.ts`, `organizations.ts` (errors), `org-access.ts`, `cache-key.ts`. Docs: `/docs/organizations`.

**Rules — never weaken one to make a test pass**
- The library never stores users and never handles login. The app answers `orgAccess.getRole(userId, organizationId)`; only the exact string `'orgAdmin'` allows.
- Fail closed: callback throws, times out (`roleTimeoutMs`, default 3 s), storage error, unknown tenant/org → deny.
- Organization slugs: same rules as tenant slugs (`assertValidOrganizationSlug`), unique. Core checks first (clear `OrganizationSlugTakenError`); the database's unique index (SQL, Prisma, Mongo `tenant_organizations.slug`, memory) stops concurrent duplicates, and core maps that failure to the same error.
- `deleteOrganization` refuses while tenants remain unless `{ detachTenants: true }`. A tenant never moves between organizations silently (detach first) — also through `updateTenant` / `createTenant`.
- Clearing `organizationId` uses `null` (Prisma ignores `undefined`, the Mongo driver drops it). Every storage must treat `null` as "remove the field" (contract suite checks it).
- Switch state = HMAC-SHA256 signed token (`secret` ≥ 32 chars), bound to user + organization + tenant, with expiry. Never trust a plain header: `orgAdminMiddleware()` deletes `FORGEABLE_TENANT_HEADERS` (+ the resolver header) after reading the token.
- EVERY request re-checks: signature + expiry, same user, role still `orgAdmin`, tenant still attached to THAT organization, organization exists, tenant active. So detach / delete / role removal / suspension take effect on the next request.
- One tenant per request: a fresh `TenantContextManager.run()` per request; `switchTenant()` calls plugin `onTenantSwitch(from, to)` so per-tenant state (caches, AI conversations) can be dropped. No cross-tenant dashboard API.
- Audit: every switch (`organization.tenant.switched`) and every denied attempt (`organization.access.denied`) → `audit_logs` with actor, organization, from, to, outcome, reason, stage, IP — even with `auditEnabled: false`. No audit record → no switch. Denial responses carry no reason (no tenant-id probing); the reason is in the audit log + event.
- Tests: organization cases are part of `defineAdapterContractTests` (all 4 database adapters) and `defineOrganizationContractTests` (any `StorageAdapter`: memory, `createMongoStorage`, `createPrismaStorage`). Switching: `tenant-core/src/__tests__/org-access.test.ts`, `tenant-next/src/__tests__/org-switch.test.ts`, `examples/express-any-database/test/org-admin.test.js`.

**Phase C (NOT built):** a built-in `organization_members` store (userId, organizationId, role) across all storage adapters, then invites. Build only after the maintainer's WRITTEN approval is recorded in `progress.md`.

## 4. DOCS STYLE GUIDE (applies to ALL documentation you write)

> Copied verbatim from the maintainer's brief. Follow it for README, package READMEs and the docs site.

Target reader: a college fresher who knows basic JavaScript and Express, but has
NEVER heard of multi-tenancy. Write for them.

LANGUAGE RULES:
- Short sentences. One idea per sentence. Max 15 words per sentence where possible.
- Active voice always. ("The library finds the tenant" — not "The tenant is found
  by the library".)
- No jargon without an immediate one-line explanation. First time you say
  "multi-tenancy", explain it: "multi-tenancy = one app serves many
  customers (tenants), and each customer's data stays separate."
- Never use the words "simply", "just", "obviously", "easy" — beginners find
  these frustrating when they are stuck.
- Write all docs, READMEs and code comments in plain English. No Hinglish.
- Define every term the first time: tenant, strategy, resolver, storage adapter,
  ORM adapter. One line each, in a small "Terms" box.

STRUCTURE RULES (docs site pages, in this exact order):
  Page 1 — "What is this?"
    - 2-sentence explanation + one simple diagram (text/mermaid):
      request → find tenant → filter data → response
    - A "Is this for me?" section: 3 bullet points describing who needs this.
  Page 2 — "5-Minute Quick Start"
    - The exact quick start from Step 1d. NOTHING else on this page except a
      final "What happened?" explanation (3 bullets).
  Page 3 — "Which strategy should I choose?"
    - A 3-row table: strategy | what it means | when to use.
    - End with one bold recommendation: "Not sure? Use tenantId. You can change
      later."
  Page 4 — "Common Tasks"
    - One section per task: create a tenant, list tenants, delete a tenant,
      check permissions. Each = 5-10 line code snippet + 1-line explanation +
      expected output.

EXAMPLE RULES (this is critical):
- EVERY concept must be followed by a runnable code example within 3 paragraphs.
- Every code example must show its EXPECTED OUTPUT right after it, e.g.:
    // Output: [{ name: "Rahul", email: "rahul@acme.com" }]
- Start with the simplest possible example, then progressively add complexity
  (simple example → add a second tenant → add permissions). Never jump.
- Every example must use the SAME stack (Express + MongoDB) unless the page is
  explicitly about a different stack. No mixing databases in one example.
- Show the folder structure as a small tree at the start of the quick start:
    my-tenant-app/
    ├── db.js
    ├── models.js
    ├── tenant.js
    └── server.js
- After each code block, add one line: "What happened here?"
  with a 1-2 sentence explanation.

VERIFICATION RULE:
- Before writing any snippet into docs, grep the actual package source to confirm
  every import and function name exists. If it doesn't exist, fix the code first,
  then write the doc. Docs must NEVER describe APIs that don't exist.

### How the style guide is enforced in this repo

| Rule | Tool |
|---|---|
| Docs code lives in ONE place | `docs/src/content/snippets.ts` (site) — never paste code into a page |
| Quick start identical everywhere | `examples/express-mongodb-mongoose/*.js` is the source. `node docs/scripts/sync-quickstart.mjs` (site) and `node scripts/build-readme.mjs` (README, from `scripts/README.template.md`) |
| README code = tested code | In `scripts/README.template.md` write `{{snippet:NAME}}` to include a snippet from `snippets.ts`. `verify-doc-outputs.mjs` fails if a root-README block with `// Output:` is not a verified snippet |
| Every import exists | `node scripts/check-doc-snippets.mjs <consumer-app>` type-checks all README + site snippets against the packed packages |
| `docs/src/content/packages/<name>` (site package pages): examples, links and exports are right | `node scripts/verify-package-docs.mjs <name> [...]` (needs a build). tenant-core and tenant-express need no database; the others need an EMPTY throwaway server in `TENANT_TEST_{MONGO,PG,MYSQL,MSSQL}_URL` (the script drops every database on it, and refuses to start if it has any) |
| Every `// Output:` is true | `TENANT_TEST_MONGO_URI=… node scripts/verify-doc-outputs.mjs` runs `@snippet js run` / `run-alone` examples on a real MongoDB |
| Quick start works end-to-end | `TENANT_TEST_MONGO_URI=… pnpm --filter example-express-mongodb-mongoose test` |
| Public changelog is right | After every npm publish, add the release to `docs/src/content/changelog.ts` (`/docs/changelog`). Never before the version is on npm. Security fixes: what and which versions, never how to attack |
| Banned words | `grep -rniwE "simply\|just\|obviously\|easy\|easiest\|easily" README.md packages/tenant-{core,express,mongoose,mongodb,storage-mongodb}/README.md docs/src` must print nothing |
| JSX glued words | scan rendered HTML for `</code>word` — fix with `{" "}` |

## 5. Workflow (every session)

1. **Read `progress.md`** → the RESUME HERE block gives the next exact task.
2. Pick the **top pending task** of the current step. One step at a time. Never touch DELAYED packages.
3. Implement it.
4. **Test it** — a code change counts only when a test covers it and passes.
5. **Update `progress.md`** after every meaningful chunk: files changed, commands run, results, decisions + why. Blocked → mark `[!]` with the reason and move to the next independent task.
6. At session end, **rewrite the RESUME HERE block completely**.
7. Commit (only when the maintainer asks).

### Commands

```bash
pnpm install
F="--filter=@node-tenant/tenant-core --filter=@node-tenant/tenant-express --filter=@node-tenant/tenant-mongoose --filter=@node-tenant/tenant-mongodb --filter=@node-tenant/tenant-storage-mongodb"
npx turbo run build test typecheck $F                       # 15/15 expected
docker compose -f docker-compose.test.yml up -d --wait      # test databases (Docker Desktop must run)
pnpm test:adapters                                           # contract suite × 4 adapters + switching test (real DBs)
export TENANT_TEST_MONGO_URI=mongodb://127.0.0.1:27017
pnpm --filter @node-tenant/tenant-mongoose test              # + real MongoDB
pnpm --filter @node-tenant/tenant-storage-mongodb test       # + real MongoDB (races, indexes)
pnpm --filter example-express-mongodb-mongoose test          # quick start e2e
pnpm --filter @node-tenant/ai test                     # AI gateway: security suite direct + through /openai /anthropic /gemini /mcp, on SQLite (+ Mongo/PG/MySQL/MSSQL when their env vars are set)
pnpm --filter @node-tenant/ai build && node scripts/check-ai-imports.mjs   # core entry + converters import NO provider SDK (also part of pnpm test:adapters)
node scripts/verify-doc-outputs.mjs                          # every // Output: (adapter-run snippets also need TENANT_TEST_PG_URL / _MYSQL_URL / _MSSQL_URL)
pnpm --filter docs lint && pnpm --filter docs build          # docs site
pnpm clean:test                                              # delete ALL test output (generated Prisma clients, test DBs, doc-verify files); `pnpm test` recreates it
```

### Verify the quick start like a new user would

```bash
for p in tenant-core tenant-express tenant-mongoose tenant-mongodb tenant-storage-mongodb; do (cd packages/$p && pnpm pack --pack-destination /tmp/nt-tarballs); done
mkdir /tmp/my-tenant-app && cd /tmp/my-tenant-app && npm init -y && npm pkg set type=module
npm install express mongoose /tmp/nt-tarballs/node-tenant-tenant-{core,mongoose,storage-mongodb}-*.tgz
# copy db.js, models.js, tenant.js, server.js FROM README.md, then:
MONGO_URI=mongodb://127.0.0.1:27017/nt_verify_tmp node server.js   # run README curls, compare with "# Output:" lines; drop nt_verify_tmp
# snippets (once): npm install -D typescript @types/express @types/node mongodb /tmp/nt-tarballs/*.tgz
node <repo>/scripts/check-doc-snippets.mjs /tmp/my-tenant-app
```

## 6. Known issues log

| # | Issue | Where | Status |
|---|---|---|---|
| 1 | **Mongoose README mismatch**: README used `tenantMongoosePlugin` + `mongoose.plugin(...)` (never existed) and "WHERE tenant_id" SQL wording for a MongoDB package | `packages/tenant-mongoose/README.md`, docs | **Fixed** — docs match real exports; a real `tenantIdPlugin` was added (maintainer's choice) |
| 2 | **Slug SQL injection**: slugs went into DB names / SQL unchecked | core; legacy `create*DatabaseAdapter` in postgres / mysql / sqlserver | **Fixed** — core validates on create/update; every legacy SQL adapter method validates before any SQL (tests: `legacy-slug.test.ts` in each package); the new adapters validate via `assertSafeSqlName`. Contract suite checks unsafe slugs |
| 3 | **Incomplete ORM scoping**: Prisma / TypeORM / Sequelize are missing update / delete / upsert scoping | `packages/tenant-prisma/src/index.ts`, `tenant-typeorm`, `tenant-sequelize` | **Prisma: all 13 audit gaps fixed 2026-11-29** (`packages/tenant-prisma/AUDIT.md`): tenantId strategy rewritten on Prisma Client Extensions and tested on a real SQLite Prisma client; schema/database strategies route to per-tenant clients via `getClient`. Still needs real-PostgreSQL tests + docs before leaving "coming soon". TypeORM / Sequelize: DELAYED, not audited |
| 4 | **Fastify context propagation bug**: `TenantContextManager.run(ctx, () => resolve())` in a hook — context never reaches the handler | `packages/tenant-fastify/src/index.ts:51` | Open — DELAYED (idea: `AsyncLocalStorage.enterWith` or wrap the handler) |
| 5 | **Organizations "atomically" comment without a real transaction** | `packages/tenant-organizations/src/index.ts:53` | Open — DELAYED (core's own organization API does not use this package) |
| 6 | Resource shares: `expiresAt` was stored but never checked → an expired share still granted access | `packages/tenant-core/src/permissions.ts` (`canAccess`, `isShareExpired`) | **Fixed 2026-11-29** — expired at/after `expiresAt`, string dates accepted, unreadable dates fail closed; owner access unaffected. Tests: `permissions.test.ts`; real-Mongo proof: Common Tasks `taskShareExpiry` |
| 7 | `tenantIdPlugin` did not scope `bulkWrite()` (real Mongo: tenant B's bulk update overwrote tenant A's docs). Also found: on **Mongoose 8** the `insertMany` hook received no arguments (Kareem uses `fn.length`; `(...args)` has length 0) → `insertMany(..., { lean: true })` saved docs without `tenantId` | `packages/tenant-mongoose/src/tenant-id-plugin.ts` | **Fixed 2026-11-29** — `pre('bulkWrite')` scopes filters, stamps inserts/replacements, guards updates (incl. pipelines, `$rename` etc.); both hooks declare 3 params (regression test). Still NOT scoped: raw `Model.collection.*`, `$lookup` targets (documented) |
| 8 | No unique index on `tenants.slug` → concurrent requests could create one slug many times (real Mongo: 5 concurrent creates → 5 tenants) | `packages/tenant-storage-mongodb/src/index.ts` | **Fixed 2026-11-29** — auto indexes on first use (unique slug + domain), clear duplicate errors, warning if old duplicates block the index, `ensureIndexes()` / `{ autoIndex: false }`. Tests: `storage.test.ts`, `integration.test.ts` (real Mongo) |
| 9 | `deleteTenant()` removed only the tenant record; its documents stayed (`tenantId` strategy) | core `manager.ts`, `cleanup.ts`; mongoose `tenant-id-plugin.ts` | **Fixed 2026-11-29** — opt-in `deleteTenant(id, { deleteData: true })`: core runs registered cleaners inside the tenant's context first (failure keeps the record); tenantIdPlugin registers each compiled model (`schema.on('init')`), opt-out `deleteWithTenant: false`. Note: a model is only cleaned if its file was imported (compiled) in that process |
| 10 | Scaffolds already on npm: `tenant-storage-prisma@0.1.2`, `tenant-postgres@0.1.0` | npm registry | Maintainer action — see `packageinstallation.md` |
| 12 | Common data API (`tenant.db()`) supports equality filters, one sort field and limit only — no ranges, `$in`, joins or nested fields | `tenant-core/src/adapter.ts` | By design for now (portable across 4 databases). Use the native connection (`switchTo`) or an ORM for complex queries |
| 13 | SQL Server migration files must not contain `GO` (one batch per file) | `tenant-sqlserver` | Documented |
| 14 | `migrateAll()` fails if any tenant in the list has no schema/database for this adapter's `dbPrefix` (e.g. tenants created by another app config) | `tenant-core/src/sql.ts` | By design (fail loudly); contract tests use a per-run database |
| 15 | Organization slugs were unique on SQL storages but NOT on MongoDB storage, and never validated | `tenant-storage-mongodb`, core `manager.ts` | **Fixed 2026-12-21** — slug rules + unique check in core, unique index on MongoDB; contract suite checks it (also concurrent creates) |
| 16 | `orgAccess.getRole()` runs on every org-admin request; a slow auth service slows every admin request | `org-access.ts` | By design (fresh checks). Apps may cache roles for a few seconds themselves |
| 17 | Every invalid switch token writes one `organization.access.denied` audit row → a client can grow `audit_logs` | `org-access.ts` | Accepted (audit is required); rate-limit admin routes in the app |
| 18 | B7 for tenant-ai: on `main`, tenant-ai is still docs-only (the real `@node-tenant/ai` is on branch `tenant-ai`, PR #4). Core already gives it what it needs (context per call, `onTenantSwitch`, `ctx.orgAdmin`) | `packages/tenant-ai` | `[!]` Blocked until PR #4 is merged — then add a switch test there |
| 11 | Root `pnpm release` ran `changeset publish`, which publishes EVERY unpublished package (dry run listed 14 scaffolds incl. tenant-ai and DELAYED ones) | root `package.json` | **Fixed 2026-11-29** — `release` now builds, tests and publishes only the 5 REQUIRED packages (`pnpm --filter … publish`) |
| — | Fixed earlier: ESM `require('mongoose')` crash; adapters using registry `tenant-core`; `runAsTenant` + un-awaited Query; `tenant-express` repo version behind npm; `tenant-mongodb` console logging | — | Fixed (see progress.md log) |

## 7. Docs site notes

- Next.js **16** (App Router, Turbopack). Read `docs/node_modules/next/dist/docs/` before using new APIs.
- Pages: `/docs` (1. What is this?), `/docs/quick-start`, `/docs/strategy`, `/docs/common-tasks`, `/docs/organizations` (`orgAdminJs` is generated from `examples/express-any-database/org-admin.js`), `/docs/database-support`, `/docs/switching-databases`, 5 package pages, `/docs/tenant-prisma`, `/docs/roadmap`, `/docs/roadmap/[name]`, `/docs/tenant-ai`.
- Snippet modes in `snippets.ts`: `@snippet js|ts` (type-checked), `run` / `run-alone` (MongoDB quick-start harness), `adapter-run` (run in `examples/express-any-database` with test DB URLs swapped in), `prisma-run` (run on SQLite by the tenant-prisma test).
- Sidebar: `docs/src/content/nav.ts`. Roadmap data: `docs/src/content/roadmap.ts`. tenant-ai copy: `docs/src/content/tenant-ai.ts`.
- Components: `CodeBlock`, `Explain` (+ `TermsBox`), `FlowDiagram`, `ComingSoon`, `TenantAiCard`, `SiteHeader`.
- Page `/docs/tenant-prisma` (covers tenant-prisma + tenant-storage-prisma; `/docs/tenant-storage-prisma` redirects to it). Its code: `prismaDbJs` / `prismaTenantJs` generated from `examples/express-prisma-postgres` by `sync-quickstart.mjs`, and `@snippet js prisma-run` snippets that `packages/tenant-prisma/src/__tests__/docs-snippets.sqlite.test.ts` RUNS on SQLite (`test/docs-harness`). That test also keeps `packages/tenant-prisma/README.md` identical to the verified code. `check-doc-snippets.mjs` skips `prisma-run`.
- Stale CSS in dev → stop the server, delete `docs/.next/dev`.

## 8. tenant-ai — secure, bring-your-own-AI data gateway

**What it is.** NOT an AI client. A gateway between the user's own AI (any provider or a local model) and the tenant's data. The AI never connects to the database, never sees connection strings, schema internals or other tenants, and cannot write SQL / Mongo queries. It can only call a fixed set of tools with structured arguments; the gateway validates and compiles them.

```
User's AI (untrusted) → tenant-ai gateway (policy + validation) → tenant-scoped executor → database
```

**Package: tenant-ai is ONE package with subpaths** (`packages/tenant-ai`; tsup entries `src/index.ts`, `src/<provider>/index.ts`, ESM + CJS + types, `splitting: true` so every subpath shares one copy of the core)

| Import | Source | What | Imports at runtime |
|---|---|---|---|
| `@node-tenant/ai` | `src/index.ts` | the gateway (phases 1, 3, 4, 5, 6) | `tenant-core` only; `mongoose` / `@prisma/client` are optional peers, never imported (duck typing) |
| `@node-tenant/ai/openai` | `src/openai/` | `openaiLLM({ client, model })` + converters (Chat Completions; also Ollama / vLLM / LM Studio / Azure via `baseURL`) | nothing — no SDK, not even its types; the user installs `openai` and passes the client (`OpenAIClientLike`) |
| `@node-tenant/ai/anthropic` | `src/anthropic/` | `anthropicLLM({ client, model })` + converters (Messages API, thinking blocks replayed unchanged via `raw`, refusals, optional `betas`) | nothing (`AnthropicClientLike`) |
| `@node-tenant/ai/gemini` | `src/gemini/` | `geminiLLM({ client, model })` + converters (functionCall parts, thought signatures replayed via `raw`, id-less calls) | nothing (`GeminiClientLike`) |
| `@node-tenant/ai/mcp` | `src/mcp/` | `createTenantAIMcpServer({ ai, tenant, identity })` (stdio / in-process) and `createTenantAIMcpHttpHandler({ ai, tenant, authenticate })` (Streamable HTTP) | `@modelcontextprotocol/sdk` — an OPTIONAL peer (`peerDependenciesMeta`) |

Rules: the core entry and the three converters never import a provider SDK (runtime or type). Provider SDKs are only devDependencies (for the tests) and are `external` in tsup, so a slip shows up by name. Two checks enforce it: `scripts/check-ai-imports.mjs` (follows every import/require of each built entry incl. shared chunks; also checks package.json; runs in `pnpm test:adapters` = CI) and `src/__tests__/package-boundaries.test.ts` (same on the source, no build needed).

**Developer API**
```js
const ai = createTenantAI({ tenant, models: [User, Order, Product] });   // Mongoose models or Prisma delegates (db.user)
const answer = await ai.ask(question, { llm, user: req.user });          // user = { id, permission, tags? } from YOUR auth
ai.query(plan, { user })   ai.search(text, { user })   ai.preview()   ai.tools()
ai.propose(change, { user })  ai.approve(id, { user })  ai.reject(id, { user })  ai.pendingActions({ user })   // phase 6
```
Options (all optional except tenant/models): `hide`, `redact` (list = mask, or `{ 'User.email': 'hash', phone: 'drop', 'Customer.*': 'mask' }`), `detectPII` (`true` or `['email','phone','card','aadhaar','pan','iban','ssn']`), `definitions`, `knowledge`, `history`, `writes`, `permissions`, `limits`, `readOnlyConnection`, `allowWritableConnection`, `auditHashKey`, `audit`, `discovery`, `instructions`, `logger`.
`llm` = `({ messages, tools }) => Promise<{ text, raw? } | { toolCalls: [{ id, name, arguments }], raw? }>`. `raw` = the provider's own content, sent back unchanged by the adapters.

**Tools the AI can get** (fixed at startup, same list every round): `query_data` (always) · `search_knowledge` (only with `knowledge`) · `propose_change` (only with `writes`). No raw query tool exists, not behind any flag.

**Security principles (non-negotiable; every task is gated by these)** — where each lives in code:

| # | Rule | Enforced in |
|---|---|---|
| S1 | The LLM is not a security boundary | all checks are code: `validate.ts`, executors, `gateway.ts`, `writes.ts`, `knowledge.ts` |
| S2 | Tenant only from `tenant.current()`; no tenantId in any schema | `requireTenant()`; `PLAN_KEYS`; tenant field always hidden (`semantic.ts`); knowledge/actions keyed by context tenant; MCP sessions bound at connect |
| S3 | No raw query tool | tools above (`prompt.ts`); definitions compile to plan filters only |
| S4 | Read-only by default, enforced at the data source | executors only read; production refuses to start without `readOnlyConnection: true`; writes (phase 6) need `writes.models` on a separate writable connection when the read one is read-only |
| S5 | Only listed models; sensitive names hidden; `hide` | `sensitive.ts`, `semantic.ts`; models without `tenantId` refused |
| S6 | Validate before execution; values parameterized | `validate.ts` (also re-run on expanded definitions and on every write at propose AND approve time) |
| S7 | Limits: maxRows 50 (capped), joins 2, groupBy 2, timeout 5 s, rate limits | `validate.ts`, `withTimeout` + `maxTimeMS`, `RateLimiter` (in-memory, per process) — search and propose count too |
| S8 | PermissionEngine check; AI never more than the user | per model (`permissions`); knowledge chunks by level + tags; proposing a write needs the approver level too |
| S9 | Audit every call; values HMAC-hashed | `storage.createAuditLog` with `action: ai.query / ai.search / ai.propose / ai.approve / ai.reject`; audit failure = no data |
| S10 | Only allowed fields leave; redaction before the LLM | `output.ts` (`filterResult`, strategies mask/hash/drop), `redact.ts` (PII patterns); same scan on knowledge passages |
| S11 | Data is untrusted; fixed tool surface | `type: 'untrusted_data'` for rows and passages; frozen tool JSON copied every round |
| S12 | Fail closed | NO_TENANT / NO_USER / INTEGRITY_ERROR (row, joined row or knowledge chunk of another tenant) / AUDIT_FAILED / NOT_FOUND (action of another tenant) |
| S13 | No secrets in prompts, logs, errors, docs | DB errors → generic `EXECUTION_FAILED`; prompt has no tenant id; audit never stores values or search text |

**Plan format (`query_data`)**
```
{ model, definition?, filters?: [{ field, op, value }], select?, sortBy?: { field, direction } | [..2], limit?,
  count?, aggregate?: { fn: sum|avg|min|max, field }, groupBy?: [fields], include?: ['relation', 'a.b'] }
ops: eq ne gt gte lt lte in contains        unknown keys anywhere → INVALID_PLAN
```
`INVALID_PLAN` / `TIMEOUT` go back to the AI so it can retry, everything else stops `ask()`.

**Phase 3 — redaction.** Strategies per `Model.field`, per field everywhere, or `Model.*` (never the id): `mask` → `[redacted]`; `hash` → `hash:<16 hex>` (HMAC keyed by `auditHashKey` AND the tenant id, so equal values match inside a tenant and never across tenants); `drop` → key removed. Redacted fields can be selected only (never filtered/sorted/grouped/aggregated, never written, never used by a definition). Hiding or redacting a reference (the relation name, e.g. a Mongoose ref path, or its foreign key, e.g. Prisma `userId`) also removes that relation, because the joined record's id IS the concealed value (`semantic.ts`; `output.ts` never lets an include overwrite a redacted key). Found by the 2026-12-10 security review. `detectPII` scans every other string (rows, group keys, knowledge passages) and replaces matches with `[redacted:<kind>]`; cards are Luhn-checked. Audit: `redacted: ['User.email']`, `pii: ['Product.notes:email']` (kinds, never values).

**Phase 4 — definitions.** `definitions: { 'active user': 'User where lastLoginAt in last 30 days', 'big order': 'Order where amount >= 100 and status = "paid"', vip: { model, filters, description? } }`. Grammar: `<Model> where <cond> and <cond>…`; cond = `field (=|!=|>|>=|<|<=|contains) value` · `field in (a, b)` · `field is [not] null` · `field [not] in last N minutes|hours|days|weeks|months`. No `or` (make two definitions). Each is checked at startup with `validatePlan` → CONFIG error for hidden / redacted / tenant / unknown fields or models. The AI sends `{ definition: name, filters?: [...] }`; the expansion is validated again, with limits, permissions and audit (`definition` in the entry).

**Phase 5 — knowledge (RAG) and history.** `createTenantKnowledge({ tenant, embed, store })`: `ingest({ source, text, permission?, tags? })` / `remove(source)` / `search(text, { user, limit })`, tenant from context only. Chunks carry tenantId, source, permission (minimum level) and tags (user needs one). Stores (`createMemoryKnowledgeStore`, `createPrismaKnowledgeStore(db.knowledgeChunk)`, `createMongooseKnowledgeStore(Model)`) put tenant/permission/tag filters INSIDE the database query before ranking; the gateway re-checks every hit (INTEGRITY_ERROR). Embedding cache, conversation history (`history: createMemoryConversationStore()`, `ask(q, { conversationId })`) and action keys use `scopedKey(tenantId, ...parts)` = JSON array → no collisions. DB stores rank at most `maxCandidates` (2000) rows of the tenant in process; for big corpora write a store on a vector DB with the same filter in its query.

**Phase 6 — writes (off by default).** Built: 6.2 write actions. `writes: { allow: { Order: { create: [...], update: ['status'] } }, models?, permission? ('write'), expiresInMs? (15 min), store? }`. The AI calls `propose_change` → a PENDING action (nothing changes). Your app shows `ai.pendingActions()` and a person calls `ai.approve(id, { user })`. Rules: one record per action, by id; no deletes; ids and tenant field never writable; every reference (foreign key) must point at a record of the same tenant (checked at propose and again at approve); target found by id AND tenant; runs once (atomic claim; approving again returns the first result); expired / rejected / failed actions are closed; an action of another tenant is NOT_FOUND. **Not built: 6.1 advanced free-form query mode** — it would need DB-level enforcement (RLS / per-tenant role + read-only role + AST allow-list + statement timeout) that this library can't guarantee for every adapter; the structured plan covers the use cases. Do not add it without a new written approval and that enforcement.

**Tests.** ONE suite, `packages/tenant-ai/src/__tests__/security-suite.ts`, run on every database and through every front end:

| Run | Databases | How |
|---|---|---|
| `tenant-ai` | SQLite always; PostgreSQL / MySQL / SQL Server when `TENANT_TEST_PG_URL` / `_MYSQL_URL` / `_MSSQL_URL` are set; MongoDB when `TENANT_TEST_MONGO_URI` is set | `prisma.security.test.ts` (generated clients `test/generated*`, schemas `test/schema*.prisma`, pushed to a `tenant_ai_test` database by `test/prepare-db.mjs` = `pretest`), `mongoose.security.test.ts` |
| `openai.test.ts` / `anthropic.test.ts` / `gemini.test.ts` (subpaths `/openai` `/anthropic` `/gemini`) | same | the REAL SDK talks to a simulated provider (custom `fetch`) that converts wire ↔ neutral; Anthropic/Gemini simulations reject a follow-up whose thinking block / thought signature was changed; wire bodies are checked for leaked PII and for any `tenant` in the tools the converter sends |
| `mcp.test.ts` (subpath `/mcp`) | same | every `query` / `search` goes through a real MCP client → server; plus Streamable HTTP tests (401/403/404, scope, Origin, session hijack with another token → 403) and the full tool list (knowledge + writes) without a tenant field |

Test models are PLAIN (no tenantIdPlugin / no tenant-prisma extension). `gateway.unit.test.ts` (fake discovery) and `redact.unit.test.ts` cover the rest. A failing security test blocks release. When you change scoping code, re-run the mutation check (plant the bug, see the suite fail, restore) — progress.md session log lists the mutations used.

### How to add a new ORM discovery adapter (recipe)

1. Create `src/discovery/<orm>.ts` exporting `create<Orm>Discovery(): DiscoveryAdapter` with `name`, `matches(model)` (duck typing — never import the ORM), `nameOf(model)`, `discover(model, knownModels)`.
2. `discover` returns `{ entity, execute, write? }`. `entity` = `{ name, fields: [{ name, type: 'string'|'number'|'boolean'|'date'|'id'|null, hiddenByOrm?, referencesModel? }], relations: [{ name, target, kind, foreignKey? }], tenantField }`. Map anything you can't query safely to `type: null` (it gets hidden). Keep only relations whose target is in `knownModels`, but set `referencesModel` on every foreign-key field (known target or not) so phase 6 can refuse unverifiable references.
3. `execute(query, ctx)` gets a **validated** `CompiledQuery`. It MUST: read only; add `tenantField = ctx.tenantId` to the main query AND to every join, inside the query; verify every returned row (and joined row) has the current tenant and throw `INTEGRITY_ERROR` otherwise; select only `query.select` (+ the tenant field for the check); pass values as parameters; honour `ctx.timeoutMs` if the driver supports it.
4. `write(op, ctx)` (optional, phase 6): create sets the tenant field from `ctx`; update matches id AND tenant and must change exactly one row (else `NOT_FOUND`); refuse writing the id or tenant field; never delete.
5. Register it in `createTenantAI` (built-ins) or pass it via `discovery: [...]`.
6. Add a `Backend` in `src/__tests__/backends.ts` (seed, insertOrder, knowledge store, orderUserField, countAllUsers, close) over a real database, run `defineSecuritySuite(...)`, add a discovery test, run the mutation check.

### How to add a new AI provider adapter (recipe)

1. New folder `packages/tenant-ai/src/<provider>/index.ts` + a tsup entry + an `exports` / `typesVersions` entry `./<provider>` in package.json. Do NOT import the provider SDK (not even `import type`): write the few wire types you need by hand and accept the client as a structural `<P>ClientLike`. Add the SDK as a devDependency only (for the test) and to tsup `external`, and add the entry to `scripts/check-ai-imports.mjs` and `package-boundaries.test.ts`. A provider that truly needs its SDK at runtime (like MCP) gets it as an OPTIONAL peer.
2. Export pure converters (`to<P>Tools`, `to<P>Messages`, `from<P>Response`) and `<p>LLM({ client, model, ... })` returning an `LLMFunction`. Keep the provider's own response content in `raw` and send it back unchanged; put all tool results of one round in one message if the API requires it; map refusals to a plain answer; never force a tool call.
3. Test (`src/__tests__/<provider>.test.ts`): create the REAL SDK client with a custom `fetch` to a simulated server that converts the wire body back to neutral, calls the scripted LLM, and answers in the provider's wire format; call `defineSuiteOnAllBackends(..., { label, wrapLLM })` so the whole security suite runs through it on every database.
