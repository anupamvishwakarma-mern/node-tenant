# @node-tenant/tenant

> Multi-tenancy for Node.js. Express + MongoDB, set up in 5 minutes.

[![npm version](https://img.shields.io/npm/v/@node-tenant/tenant-core)](https://npmjs.com/package/@node-tenant/tenant-core)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-20+-green)](https://nodejs.org/)

---

## What is this?

**Multi-tenancy** = ek hi app se kai customers (tenants) ko serve karna, har customer ka data alag.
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

**Yahan kya hua?** You created a project and installed Express, Mongoose and 3 node-tenant packages.

### 2. `db.js`

```js
// db.js — MongoDB se connect karta hai (sab tenants ka data isi ek database me)
import mongoose from 'mongoose';

const MONGO_URI = process.env.MONGO_URI ?? 'mongodb://127.0.0.1:27017/my_tenant_app';
await mongoose.connect(MONGO_URI);
```

**Yahan kya hua?** The app connects to one MongoDB database. All tenants share it.

### 3. `models.js`

```js
// models.js — User model; tenantIdPlugin har user ko uske tenant se jod deta hai
import mongoose from 'mongoose';
import { tenantIdPlugin } from '@node-tenant/tenant-mongoose';

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true },
});
userSchema.plugin(tenantIdPlugin); // har query apne aap sirf current tenant ka data dekhegi

export const User = mongoose.model('User', userSchema);
```

**Yahan kya hua?** Every user gets a `tenantId`. Every `User` query is filtered by the current tenant.

### 4. `tenant.js`

```js
// tenant.js — yahi aapka poora multi-tenant setup hai
import { createTenant } from '@node-tenant/tenant-core';
import { mongooseStorage } from '@node-tenant/tenant-storage-mongodb';

export const tenant = createTenant({
  strategy: 'tenantId',       // 'tenantId' | 'schema' | 'database'
  resolver: 'subdomain',      // 'subdomain' | 'domain' | 'path' | 'header'
  storage: mongooseStorage(), // where tenant records are saved
});
```

**Yahan kya hua?** This is the whole multi-tenant setup. The tenant comes from the subdomain: `acme.localhost` → tenant `acme`.

### 5. `server.js`

```js
// server.js — Express app: tenant banao, user banao, users padho
import express from 'express';
import './db.js';
import { User } from './models.js';
import { tenant } from './tenant.js';

const app = express();
app.use(express.json());

// Naya tenant (company) banao — is route ko tenant ki zarurat nahi
app.post('/tenants', async (req, res) => {
  try {
    const created = await tenant.addTenant({ name: req.body.name, slug: req.body.slug });
    res.status(201).json({ name: created.name, slug: created.slug });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Ek line — iske baad har route me tenant subdomain se pehchana jayega
app.use(tenant.middleware());

// Current tenant me naya user banao (tenantId apne aap lagega)
app.post('/users', async (req, res) => {
  const user = await User.create({ name: req.body.name, email: req.body.email });
  res.status(201).json({ name: user.name, email: user.email });
});

// Sirf current tenant ke users milenge
app.get('/users', async (req, res) => {
  res.json(await User.find({}, { _id: 0, name: 1, email: 1 }));
});

const PORT = process.env.PORT ?? 3000;
app.listen(PORT, () => console.log(`Server ready on http://localhost:${PORT}`));
```

**Yahan kya hua?** `POST /tenants` creates a company. After `tenant.middleware()`, every route knows the current tenant.

### 6. Run and test

```bash
node server.js
# Output: Server ready on http://localhost:3000
```

Open a second terminal:

```bash
# 1. Do tenants (companies) banao
curl -X POST http://localhost:3000/tenants -H "content-type: application/json" -d '{"name":"Acme Corp","slug":"acme"}'
# Output: {"name":"Acme Corp","slug":"acme"}

curl -X POST http://localhost:3000/tenants -H "content-type: application/json" -d '{"name":"Globex Inc","slug":"globex"}'
# Output: {"name":"Globex Inc","slug":"globex"}

# 2. Acme me ek user banao (subdomain "acme" = tenant Acme)
curl -X POST http://acme.localhost:3000/users -H "content-type: application/json" -d '{"name":"Rahul","email":"rahul@acme.com"}'
# Output: {"name":"Rahul","email":"rahul@acme.com"}

# 3. Users padho — har tenant ko sirf apne users dikhte hain
curl http://acme.localhost:3000/users
# Output: [{"name":"Rahul","email":"rahul@acme.com"}]

curl http://globex.localhost:3000/users
# Output: []

# 4. Tenant ke bina request
curl http://localhost:3000/users
# Output: {"error":"Tenant not found"}
```

**Yahan kya hua?** Acme sees Rahul. Globex sees nothing. Both use the same database.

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
// tenant.js — yahi aapka poora multi-tenant setup hai
import { createTenant } from '@node-tenant/tenant-core';
import { createMongoAdapter } from '@node-tenant/tenant-mongodb';

export const tenant = createTenant({
  strategy: 'tenantId',
  resolver: 'subdomain',
  adapter: createMongoAdapter({ connection: process.env.DATABASE_URL ?? 'mongodb://localhost:27017/myapp' }),
});
```

**Yahan kya hua?** This `tenant.js` uses MongoDB. For PostgreSQL, change only the import line and the adapter line.
Use `tenant.db('users')` for your data, and the rest of your app stays the same. See [`examples/express-any-database`](examples/express-any-database).

---

## Common tasks

The docs site has a "Common Tasks" page. It covers create, list and delete tenants, running code as a tenant, and permissions.
Every example there is tested and shows its expected output.

---

## Packages

These packages are actively developed:

| Package | What it does |
|---|---|
| [`@node-tenant/tenant-core`](packages/tenant-core) | `createTenant()`, `tenant.middleware()`, tenant context, slug checks |
| [`@node-tenant/tenant-mongoose`](packages/tenant-mongoose) | Mongoose: `tenantIdPlugin` (shared DB) and `useTenantModel` (DB per tenant) |
| [`@node-tenant/tenant-storage-mongodb`](packages/tenant-storage-mongodb) | Saves the list of tenants in MongoDB: `mongooseStorage()` |
| [`@node-tenant/tenant-express`](packages/tenant-express) | Extra Express helpers: `tenantMiddleware()`, `getCurrentTenant()` |
| [`@node-tenant/tenant-mongodb`](packages/tenant-mongodb) | MongoDB adapter: `createMongoAdapter()` |
| [`@node-tenant/tenant-postgres`](packages/tenant-postgres) | PostgreSQL adapter: `createPostgresAdapter()` (new, not released yet) |
| [`@node-tenant/tenant-mysql`](packages/tenant-mysql) | MySQL adapter: `createMysqlAdapter()` (new, not released yet) |
| [`@node-tenant/tenant-sqlserver`](packages/tenant-sqlserver) | SQL Server adapter: `createSqlServerAdapter()` (new, not released yet) |

---

## Roadmap / Coming Soon

These packages are being built. They are **not ready yet**. Please don't use them in production.

### ✨ Flagship: `@node-tenant/tenant-ai` — coming soon

> **tenant-ai — A tenant-aware AI chatbot layer.** Ek chatbot jo seedha tenant ke database se baat karta hai — aur automatically SIRF usi tenant ka data dekhta hai. Har SaaS ko aane wale mahino me aisa chatbot chahiye hoga, aur ye library usse plug-and-play banayegi. Coming soon.
>
> **The vision:** tenant-ai runs inside the tenant context. So every AI tool call sees only the current tenant's data. Every knowledge search is limited to that tenant too. You write no extra security code.

### Other packages

| Package | What it will do |
|---|---|
| `@node-tenant/tenant-prisma` | Filters your Prisma queries by tenant, automatically. Preview: [README](packages/tenant-prisma) · [example](examples/express-prisma-postgres) |
| `@node-tenant/tenant-storage-prisma` | Saves the list of tenants in your SQL database, using Prisma. |
| `@node-tenant/tenant-nestjs` | Adds tenants to NestJS apps with a module and a decorator. |
| `@node-tenant/tenant-next` | Finds the tenant in Next.js middleware and pages. |
| `@node-tenant/tenant-cli` | Creates, lists and deletes tenants from your terminal. |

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
