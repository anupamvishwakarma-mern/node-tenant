# @node-tenant/tenant

> Multi-tenancy for Node.js. Express + MongoDB, set up in 5 minutes.

[![npm version](https://img.shields.io/npm/v/@node-tenant/tenant-core)](https://npmjs.com/package/@node-tenant/tenant-core)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-20+-green)](https://nodejs.org/)

---

## What is this?

**Multi-tenancy** = one app serves many customers (tenants), and each customer's data stays separate.
This library finds the tenant of every request. Then it filters every database query to that tenant.

```
Request              →  Find tenant            →  Filter data                 →  Response
acme.myapp.com/users     slug "acme" → Acme        User.find() + { tenantId }     only Acme's users
```

### Is this for me?

- You are building one app that many companies or teams will use.
- Each company must see **only its own** data.
- You use Express and MongoDB (Mongoose).

### Terms

| Term | Meaning (one line) |
|---|---|
| **Tenant** | One customer of your app, e.g. "Acme Corp". |
| **Strategy** | How tenant data is kept apart (shared DB, schema, or own DB). |
| **Resolver** | How the library finds the tenant from a request (e.g. from the subdomain). |
| **Storage adapter** | Where the list of tenants is saved (here: MongoDB). |
| **ORM adapter** | The part that filters your Mongoose queries by tenant. |

---

## 5-Minute Quick Start

You need Node.js 20+ and MongoDB on `mongodb://127.0.0.1:27017`.

```
my-tenant-app/
├── db.js         MongoDB connection
├── models.js     User model
├── tenant.js     multi-tenant setup (3 lines)
└── server.js     Express app
```

### 1. Install

```bash
mkdir my-tenant-app
cd my-tenant-app
npm init -y
npm pkg set type=module
npm install express mongoose @node-tenant/tenant-core @node-tenant/tenant-mongoose @node-tenant/tenant-storage-mongodb
```

**What happened here?** You created a project and installed Express, Mongoose and 3 node-tenant packages.

### 2. `db.js`

```js
{{db.js}}```

**What happened here?** The app connects to one MongoDB database. All tenants share it.

### 3. `models.js`

```js
{{models.js}}```

**What happened here?** Every user gets a `tenantId`. Every `User` query is filtered by the current tenant.

### 4. `tenant.js`

```js
{{tenant.js}}```

**What happened here?** This is the whole multi-tenant setup. The tenant comes from the subdomain: `acme.localhost` → tenant `acme`.

### 5. `server.js`

```js
{{server.js}}```

**What happened here?** `POST /tenants` creates a company. After `tenant.middleware()`, every route knows the current tenant.

### 6. Run and test

```bash
node server.js
# Output: Server ready on http://localhost:3000
```

Open a second terminal:

```bash
{{TRY}}
```

**What happened here?** Acme sees Rahul. Globex sees nothing. Both use the same database.

> Windows PowerShell: use `curl.exe` instead of `curl`. Or use Postman / Thunder Client.

### What happened?

- `tenant.middleware()` read the subdomain (`acme`) and found the tenant.
- `tenantIdPlugin` saved Acme's id on Rahul and filtered every `User.find()`.
- Globex asked for users and got `[]`. It can never see Acme's data.

---

## Which strategy should I choose?

| Strategy | What it means | When to use |
|---|---|---|
| **`tenantId`** | One database. Every record has a `tenantId` field. | Most apps. Small and medium SaaS. |
| `schema` | One schema per tenant, inside one SQL database. | PostgreSQL and SQL Server apps (not MySQL or MongoDB). |
| `database` | Every tenant gets its own database (`tenant_acme`). | Big customers who need full separation. |

Which strategies you can use depends on your database — see [Database support](#database-support).

**Not sure? Use `tenantId`. You can change later.**

---

## Database support

node-tenant works with MongoDB, PostgreSQL, MySQL and SQL Server. Each database has an **adapter** — one line in `tenant.js`.

| Database | tenantId | schema | database | Migrations | Install |
|---|---|---|---|---|---|
| MongoDB | ✅ | — | ✅ | external tool | `npm install @node-tenant/tenant-core @node-tenant/tenant-mongodb mongodb` |
| PostgreSQL | ✅ | ✅ | ✅ | ✅ | `npm install @node-tenant/tenant-core @node-tenant/tenant-postgres pg` |
| MySQL | ✅ | — (schema = database) | ✅ | ✅ | `npm install @node-tenant/tenant-core @node-tenant/tenant-mysql mysql2` |
| SQL Server | ✅ | ✅ | ✅ | ✅ | `npm install @node-tenant/tenant-core @node-tenant/tenant-sqlserver mssql` |

```js
{{any:tenant.js}}```

**What happened here?** This `tenant.js` uses MongoDB. For PostgreSQL, change only the import line and the adapter line.
Use `tenant.db('users')` for your data, and the rest of your app stays the same. See [`examples/express-any-database`](examples/express-any-database).

---

## MongoDB: which package?

There are two MongoDB packages. **tenant-mongoose** is for Mongoose models. **tenant-mongodb** is the database adapter. Many apps use both.

| Your situation | Use |
|---|---|
| You already use Mongoose models (schemas, validation, populate). | **tenant-mongoose** — `tenantIdPlugin` on each schema |
| You don't use Mongoose, or you might move to PostgreSQL / MySQL / SQL Server later. | **tenant-mongodb** — `createMongoAdapter()` + `tenant.db()` |
| You want one database per tenant, created and dropped for you. | **tenant-mongodb** — `createMongoAdapter()` with strategy `'database'` |
| One database per tenant **and** Mongoose models. | **both** — `createMongoAdapter()` + `useTenantModel()`, with the same `dbPrefix` |
| You only need the list of tenants (no adapter). | **tenant-storage-mongodb** — `mongooseStorage()` (already inside `createMongoAdapter()`) |

**Not sure? Starting a new app with Mongoose? Use tenant-mongoose**, like the quick start. Add tenant-mongodb when you need one database per tenant.

The docs page "MongoDB: which package?" has tested examples that use both packages together.

---

## Organizations: one company, many websites

Some customers run more than one website. Example: Acme Group runs Acme India and Acme USA. An **organization** groups those tenants under one company.

**Do you need it?** Yes, if one customer has many websites, shops or branches, or one person should manage all of them. If every customer has one website, skip this section.

**How to add it, in 3 steps:**

1. Create the organization: `tenant.manager.createOrganization({ name, slug })`.
2. Put tenants in it: `organizationId` in `addTenant()`, or `tenant.manager.attachTenant()` later.
3. Optional: let a company admin switch between its websites. Add `orgAccess` to `createTenant()`. Your app tells the library who is an admin of which company.

```js
{{snippet:orgCreate}}```

**What happened here?** We created Acme Group and put two websites in it. `getTenantsForOrg()` lists them, and `getOrganizationBySlug()` finds the organization again.

**Rules to remember:**

- An organization slug follows the tenant slug rules (`acme_group`). Each slug can be used once.
- You can't delete an organization that still has tenants. Pass `{ detachTenants: true }` to take them out first. The tenants and their data stay.
- A tenant belongs to one organization at most. To move it, detach it first.
- Users and logins stay in your app. The library never stores them.

The docs page **Organizations** shows admin switching step by step, with an Express example.

---

## Common tasks

The docs site has a "Common Tasks" page. It covers create, list and delete tenants, running code as a tenant, and permissions.
Every example there is tested and shows its expected output.

---

## Packages

These packages are on npm:

| Package | What it does |
|---|---|
| [`@node-tenant/tenant-core`](packages/tenant-core) | `createTenant()`, `tenant.middleware()`, tenant context, slug checks |
| [`@node-tenant/tenant-mongoose`](packages/tenant-mongoose) | Mongoose: `tenantIdPlugin` (shared DB) and `useTenantModel` (DB per tenant) |
| [`@node-tenant/tenant-storage-mongodb`](packages/tenant-storage-mongodb) | Saves the list of tenants in MongoDB: `mongooseStorage()` |
| [`@node-tenant/tenant-express`](packages/tenant-express) | Extra Express helpers: `tenantMiddleware()`, `getCurrentTenant()` |
| [`@node-tenant/tenant-mongodb`](packages/tenant-mongodb) | MongoDB adapter: `createMongoAdapter()` |
| [`@node-tenant/tenant-postgres`](packages/tenant-postgres) | PostgreSQL adapter: `createPostgresAdapter()` |
| [`@node-tenant/tenant-mysql`](packages/tenant-mysql) | MySQL adapter: `createMysqlAdapter()` |
| [`@node-tenant/tenant-sqlserver`](packages/tenant-sqlserver) | SQL Server adapter: `createSqlServerAdapter()` |
| [`@node-tenant/tenant-prisma`](packages/tenant-prisma) | Prisma: every query limited to the current tenant, `createTenantIdClient()` (Prisma 5, 6, 7) |
| [`@node-tenant/tenant-storage-prisma`](packages/tenant-storage-prisma) | Saves the list of tenants with Prisma: `createPrismaStorage()` |

---

## Roadmap / Coming Soon

These packages are being built. They are **not ready yet**. Please don't use them in production.

### ✨ Flagship: `@node-tenant/ai` — beta

> **@node-tenant/ai — A secure data gateway for your own AI.** Bring your own AI. @node-tenant/ai lets it answer questions about one tenant's data. The AI never gets your database. It can only ask the gateway, and the gateway checks every request. **Beta:** `npm install @node-tenant/ai@beta` (the API can still change before 1.0).
>
> **The vision:** Your AI sends a small, structured question to the gateway. The gateway checks it and runs it, read-only, for the current tenant only. The tenant comes from the request, never from the AI. You list your models once. You write no query code.

### Other packages

| Package | What it will do |
|---|---|
| `@node-tenant/tenant-nestjs` | Adds tenants to NestJS apps with a module and a decorator. |
| `@node-tenant/tenant-next` | Finds the tenant in Next.js middleware and pages. |
| `@node-tenant/tenant-cli` | Creates, lists and deletes tenants from your terminal. |
| `@node-tenant/tenant-organizations` | Members, invites, billing and SSO for organizations. On hold: organizations and organization admins already work in `tenant-core`. Revisited only if billing, invites or SSO become needed. |

---

## Security

- Tenant slugs are checked (`^[a-z0-9_]+$`, max 50 characters) before any database sees them.
- `tenantIdPlugin` throws if a query runs without a tenant. It never returns everyone's data.
- Writing another tenant's `tenantId` throws.
- `suspended` and `inactive` tenants get **403**.

---

## Development

```bash
pnpm install
pnpm build
pnpm test

# Tests that need a real MongoDB (quick start end-to-end + mongoose)
TENANT_TEST_MONGO_URI=mongodb://127.0.0.1:27017 pnpm --filter example-express-mongodb-mongoose test
```

Working on this repo (human or AI)? Read [`process.md`](process.md) and [`progress.md`](progress.md) first.

---

## License

MIT © Anupam Vishwakarma
