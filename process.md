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
| **COMING SOON — FLAGSHIP** (docs only, no code yet) | `tenant-ai` | Documented as the future flagship. **Do not implement.** See §8. |

## 3. Coding rules

- **TypeScript 5.4+**, strict (`tsconfig.base.json`: `strict`, `noUncheckedIndexedAccess`, `noPropertyAccessFromIndexSignature`, NodeNext).
- **tsup** → ESM (`dist/index.js`) + CJS (`dist/index.cjs`) + types (`dist/index.d.ts`). Entry `src/index.ts`.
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

## 8. tenant-ai (future flagship) — before development starts

- Status: **documentation only**. Do not implement or publish until the maintainer starts it.
- **Before any tenant-ai work: replace the hardcoded default model `claude-sonnet-4-6` (`packages/tenant-ai/src/index.ts:26,43`) with the latest Claude model, and move it into config** (e.g. a documented `DEFAULT_MODEL` constant + `TenantAIOptions.model` + env override) instead of a string literal in two places.
- Design principle: every AI tool call and retrieval runs inside the tenant context → automatically isolated per tenant.
