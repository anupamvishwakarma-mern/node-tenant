# Getting started


## Prerequisites

**Simple explanation:** You need Node.js, a PostgreSQL database and Prisma.

| Requirement | Version | Note |
|---|---|---|
| Node.js | TODO: [minimum version for this package] | The repository needs 20 or newer. CI tests on 20. Prisma has its own minimum. |
| `@prisma/client` and `prisma` | 5, 6 or 7 | Tested: 5.22, 6.19, 7.10. You install them yourself. |
| Database | PostgreSQL | Tested on PostgreSQL 16. The filter is also tested on SQLite. |

```bash
node --version
```

### Common Mistakes

- `npm install prisma` without a version. It can install Prisma 8, which is not supported. Write `prisma@6`.

### Advanced notes

The filter works on Prisma's own query API. It does not depend on the database. TODO: [status on MySQL and SQL Server]

## Installation

**Simple explanation:** Create a folder and install the packages.

```bash
mkdir my-tenant-app
cd my-tenant-app
npm init -y
npm pkg set type=module
npm install express @prisma/client@6 @node-tenant/tenant-core @node-tenant/tenant-prisma @node-tenant/tenant-storage-prisma
npm install -D prisma@6
npx prisma init
```

**What happened here?** `tenant-prisma` filters your queries. `tenant-storage-prisma` saves the list of tenants. `prisma init` made `prisma/schema.prisma` and `.env`.

### Common Mistakes

- Different versions of `prisma` and `@prisma/client`. Keep them equal.

### Advanced notes

New Prisma 6 projects can get the `prisma-client` generator with an `output` folder. This guide uses `prisma-client-js`. Set it as shown below.

## Quick Start

**Simple explanation:** Five steps: schema, client, tenant setup, app, run.

```
my-tenant-app/
├── prisma/schema.prisma   tenant tables + your tables
├── db.js                  Prisma client + scoped client
├── tenant.js              multi-tenant setup
└── server.js              Express app
```

This setup is for Prisma 5 and 6. On Prisma 7, three files change: see [Prisma 5, 6 and 7](guides.md#prisma-5-6-and-7).

**Step 1: the schema.** Start `prisma/schema.prisma` like this:

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}
```

Copy the tenant tables below it. They are in `node_modules/@node-tenant/tenant-storage-prisma/schema.prisma` (models `TenantOrganization` to `AuditLog`).

Then add your own tables. Every tenant table needs a `tenantId` column:

```prisma
model User {
  id       String @id @default(cuid())
  tenantId String
  name     String
  email    String

  @@index([tenantId])
}
```

**What happened here?** `tenantId` says which tenant owns each user. You never fill it yourself.

**Step 2 and 3: `db.js` and `tenant.js`.** Copy them from the [README](/docs/tenant-prisma#setup).

**Step 4: the app.**

<!-- serve -->
```js
// server.js — Express app: create tenants, create users, read users
import express from 'express';
import { db } from './db.js';
import { tenant } from './tenant.js';

const app = express();
app.use(express.json());

// Create a new tenant (company) — this route needs no tenant
app.post('/tenants', async (req, res) => {
  try {
    const created = await tenant.addTenant({ name: req.body.name, slug: req.body.slug });
    res.status(201).json({ name: created.name, slug: created.slug });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// One line — after this, every route finds the tenant from the subdomain
app.use(tenant.middleware());

// Create a new user in the current tenant (tenantId is set for you)
app.post('/users', async (req, res) => {
  const user = await db.user.create({ data: { name: req.body.name, email: req.body.email } });
  res.status(201).json({ name: user.name, email: user.email });
});

// Returns only the current tenant's users
app.get('/users', async (req, res) => {
  res.json(await db.user.findMany({ select: { name: true, email: true } }));
});

const PORT = process.env.PORT ?? 3000;
app.listen(PORT, () => console.log(`Server ready on http://localhost:${PORT}`));
```

**Step 5: create the tables and start** (`DATABASE_URL` in `.env`):

```bash
npx prisma db push   # creates the tables in PostgreSQL
node server.js
```

**What happened here?** Prisma created every table of `schema.prisma`. The app now answers on port 3000.

In a second terminal:

<!-- curl -->
```bash
curl -s -X POST http://localhost:3000/tenants -H "content-type: application/json" -d '{"name":"Initech","slug":"initech"}'
# Output: {"name":"Initech","slug":"initech"}

curl -s -X POST http://initech.localhost:3000/users -H "content-type: application/json" -d '{"name":"Rahul","email":"rahul@initech.com"}'
# Output: {"name":"Rahul","email":"rahul@initech.com"}

curl -s http://initech.localhost:3000/users
# Output: [{"name":"Rahul","email":"rahul@initech.com"}]

curl -s http://unknown.localhost:3000/users
# Output: {"error":"Tenant not found"}
```

**What happened here?** Rahul was saved for Initech. A company that does not exist gets 401.

> Windows PowerShell: use `curl.exe` instead of `curl`.

The same app is in [`examples/express-prisma-postgres`](https://github.com/anupamvishwakarma-mern/node-tenant/blob/main/examples/express-prisma-postgres/README.md).

### Common Mistakes

- Using `prisma.user` in a route. That client is not filtered. Use `db.user`.
- A tenant table without `tenantId`. It is treated as shared by all tenants.

### Advanced notes

The route `POST /tenants` is open in this demo. Protect it with your login.
