# @node-tenant/tenant-prisma

> Prisma support for `@node-tenant/tenant`. It filters your Prisma queries by tenant.

## What it does

**Multi-tenancy** = one app serves many customers (tenants), and each customer's data stays separate.
This package adds the current tenant to every Prisma query. A tenant never sees another tenant's rows.

| Term | Meaning (one line) |
|---|---|
| **Tenant** | One customer of your app, e.g. "Acme Corp". |
| **Scoped client** | A Prisma client that adds the current tenant to every query. |
| **`tenantId` column** | The column that says which tenant owns a row. |
| **Global table** | A table without `tenantId`, shared by all tenants (e.g. countries). |

## Setup (Express + Prisma + PostgreSQL)

This setup is for Prisma 5 and 6. On Prisma 7, three files change: see [Prisma 5, 6 and 7](#prisma-5-6-and-7).

```
my-tenant-app/
├── prisma/schema.prisma   tenant tables + your tables
├── db.js                  Prisma client + scoped client
├── tenant.js              multi-tenant setup
└── server.js              Express app
```

Install the packages:

```bash
npm install express @prisma/client@6 @node-tenant/tenant-core @node-tenant/tenant-prisma @node-tenant/tenant-storage-prisma
npm install -D prisma@6
```

**What happened here?** `tenant-prisma` filters your queries. `tenant-storage-prisma` saves the list of tenants.

Copy the tenant tables into `prisma/schema.prisma`. They are in `node_modules/@node-tenant/tenant-storage-prisma/schema.prisma` (models `TenantOrganization` to `AuditLog`).

Every tenant table needs a `tenantId` column:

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

```js
// db.js — Prisma connection to PostgreSQL (DATABASE_URL in the .env file)
import { PrismaClient } from '@prisma/client';
import { createTenantIdClient } from '@node-tenant/tenant-prisma';

export const prisma = new PrismaClient();      // for the tenant list (tenant.js)
export const db = createTenantIdClient(prisma); // for app data — every query sees only the current tenant
```

**What happened here?** `db` is a scoped client. Use `db` for app data. `prisma` stays unfiltered for the tenant list.

```js
// tenant.js — your whole multi-tenant setup
import { createTenant } from '@node-tenant/tenant-core';
import { createPrismaStorage } from '@node-tenant/tenant-storage-prisma';
import { prisma } from './db.js';

export const tenant = createTenant({
  strategy: 'tenantId',                 // one database, a tenantId on every row
  resolver: 'subdomain',                // acme.localhost → tenant "acme"
  storage: createPrismaStorage(prisma), // the tenant list lives in the "tenants" table
});
```

**What happened here?** Tenants are saved in the `tenants` table. The tenant tables come from [`@node-tenant/tenant-storage-prisma`](../tenant-storage-prisma).

The full app (`server.js` with `POST /tenants`, `POST /users`, `GET /users`) is in [`examples/express-prisma-postgres`](../../examples/express-prisma-postgres).

Create the tables and start the app (`DATABASE_URL` in `.env`):

```bash
npx prisma db push   # creates the tables in PostgreSQL
node server.js
```

**What happened here?** Prisma created every table of `schema.prisma`. The app now answers on port 3000.

## Prisma 5, 6 and 7

| Prisma | Status | What changes |
|---|---|---|
| 5.x, 6.x | Tested (5.22, 6.19) | Nothing. Use the setup above. |
| 7.x | Tested (7.10) | 3 files: `schema.prisma`, `prisma.config.ts`, `db.js`. |
| 8 | Not supported yet | npm shows a peer dependency warning. |

Prisma 7 moved the database URL out of `schema.prisma`. A client also needs a **driver adapter** (the package that talks to the database). `tenant.js` and `server.js` stay the same.

Install the PostgreSQL driver adapter and `dotenv`:

```bash
npm install @prisma/adapter-pg dotenv
```

In `prisma/schema.prisma`, remove the `url` line:

```prisma
datasource db {
  provider = "postgresql"
}
```

Add `prisma.config.ts` next to `package.json`:

```ts
// prisma.config.ts — Prisma 7: the database URL lives here, not in schema.prisma
import 'dotenv/config';
import { defineConfig, env } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  datasource: { url: env('DATABASE_URL') },
});
```

**What happened here?** The Prisma CLI (`db push`, `generate`) reads the URL from this file.

```js
// db.js — Prisma 7: connects to PostgreSQL through a driver adapter
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { createTenantIdClient } from '@node-tenant/tenant-prisma';

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
export const prisma = new PrismaClient({ adapter }); // for the tenant list (tenant.js)
export const db = createTenantIdClient(prisma);      // for app data — every query sees only the current tenant
```

**What happened here?** The only change is the `adapter`. `db` filters every query, same as on Prisma 5 and 6.

```bash
npx prisma db push
node --env-file=.env server.js   # Prisma 7 does not read .env by itself
```

**What happened here?** Node loads `DATABASE_URL` from `.env`. Prisma 7 no longer does it for you.

## Using `db`

```js
import { db } from './db.js';
import { tenant } from './tenant.js';

// Create a user in Acme — tenantId is set for you
await tenant.runAsTenant('acme', async () => {
  await db.user.create({ data: { name: 'Rahul', email: 'rahul@acme.com' } });
});

// Each tenant sees only its own users
for (const slug of ['acme', 'globex']) {
  await tenant.runAsTenant(slug, async () => {
    console.log(slug, await db.user.findMany({ select: { name: true } }));
  });
}
// Output:
// acme [ { name: 'Rahul' } ]
// globex []
```

**What happened here?** Rahul got Acme's `tenantId`. Globex asked for users and got none. Inside a request, `tenant.middleware()` sets the tenant for you.

Writing another tenant's id is refused:

```js
import { db } from './db.js';
import { tenant } from './tenant.js';

// Acme tries to write data as Globex
await tenant.runAsTenant('acme', async () => {
  const globex = await tenant.getTenant('globex');
  try {
    await db.user.create({ data: { name: 'Fake', email: 'x@x.com', tenantId: globex.id } });
  } catch (err) {
    console.log(err.message.slice(0, 42));
  }
});
// Output: [tenant-prisma] Refusing to write tenantId
```

**What happened here?** Acme tried to save a user for Globex. The scoped client stopped it.

Reading by id is filtered too:

```js
import { prisma, db } from './db.js';
import { tenant } from './tenant.js';

// Globex knows Rahul's id — can it read him?
const rahul = await prisma.user.findFirst({ where: { name: 'Rahul' } });
await tenant.runAsTenant('globex', async () => {
  console.log(await db.user.findUnique({ where: { id: rahul.id } }));
});
// Output: null
```

**What happened here?** Globex knew Rahul's id. It still got `null`.

Delete a tenant together with its data:

```js
import './db.js';
import { tenant } from './tenant.js';

// Delete Acme and all its data (users, ...) in one call
const result = await tenant.deleteTenant('acme', { deleteData: true });
console.log(result.deletedDocuments);
// Output: 1
```

**What happened here?** Rahul was deleted, then the Acme tenant. Child tables are deleted before parent tables (on Prisma 5, 6 and 7).

A **global table** (no `tenantId`) can point to a tenant's row. Then that row can't be deleted. Example, a `Badge` table:

```prisma
model Badge {
  id     Int    @id @default(autoincrement())
  label  String
  userId String
  user   User   @relation(fields: [userId], references: [id])
}
```

```js
import { prisma } from './db.js';
import { tenant } from './tenant.js';

// A global table (Badge) points to Globex's user Priya
const globex = await tenant.getTenant('globex');
const priya = await prisma.user.create({ data: { tenantId: globex.id, name: 'Priya', email: 'priya@globex.com' } });
await prisma.badge.create({ data: { label: 'gold', userId: priya.id } });

try {
  await tenant.deleteTenant('globex', { deleteData: true });
} catch (err) {
  console.log(err.code);
}
console.log((await tenant.getTenant('globex')).name);
// Output:
// P2003
// Globex Inc
```

**What happened here?** The badge still pointed to Priya, so Prisma refused (`P2003` = foreign key error). The Globex tenant was kept. Delete the badge, then call `deleteTenant` again.

## What is filtered

| Operation | What happens |
|---|---|
| `findMany`, `findFirst`, `findUnique` (+ `OrThrow`), `count`, `aggregate`, `groupBy` | Adds the current tenant to `where`. Filtering by another tenant's id throws. |
| `create`, `createMany`, `createManyAndReturn` | Sets `tenantId`. Another tenant's id throws. |
| `update`, `updateMany`, `updateManyAndReturn`, `upsert`, `delete`, `deleteMany` | Only the current tenant's rows. Changing `tenantId` throws. |
| Nested `create` / `connect` / `connectOrCreate` | Children get the tenant. Connecting another tenant's row throws. |
| Foreign keys (`authorId: '…'`) | An id of another tenant's row throws. |
| `include` / `select` of a relation | Only the current tenant's rows. Another tenant's row is `null`. |
| Interactive `db.$transaction(async (tx) => …)` | `tx` is filtered too. |
| Any query without a tenant | Throws. |
| Tables without `tenantId`, and the tenant list tables | Their own rows are never filtered. Related tenant rows are. |

**Not filtered:** raw SQL (`$queryRaw`, `$executeRaw`) and the plain `prisma` client.

**TypeScript:** Prisma's types still ask for `tenantId` in `create`. Pass the current one: `tenantId: tenant.currentOrThrow().id`.

## Other strategies (schema, database)

For one schema or one database per tenant, give each tenant its own client:

```js
import { PrismaClient } from '@prisma/client';
import { useTenantPrisma } from '@node-tenant/tenant-prisma';

const prisma = new PrismaClient();
const options = {
  // key = schema name ("acme") or tenant slug — checked before use
  getClient: (key) => new PrismaClient({ datasourceUrl: `${process.env.DATABASE_URL}?schema=${key}` }),
};

app.get('/users', async (req, res) => {
  const tenantDb = useTenantPrisma(prisma, options); // this tenant's own client (cached)
  res.json(await tenantDb.user.findMany());
});
```

**What happened here?** Each tenant gets its own client and connections. Without `getClient`, it throws.

**Prisma 7:** `datasourceUrl` is gone; a client gets a driver adapter. For the schema strategy, also set `search_path` on the connection. Without it, Prisma's own queries use the tenant's schema, but raw SQL (`$queryRaw`) runs in `public`.

```js
import { PrismaClient } from './generated/prisma/client.js';
import { PrismaPg } from '@prisma/adapter-pg';

const options = {
  getClient: (key) =>
    new PrismaClient({
      adapter: new PrismaPg(
        { connectionString: process.env.DATABASE_URL, options: `-c search_path=${key}` }, // raw SQL → tenant schema
        { schema: key },                                                                // Prisma queries → tenant schema
      ),
    }),
};
```

**What happened here?** Both settings point to the tenant's schema, so every query stays inside it.

Tested on PostgreSQL 16 with Prisma 5, 6 and 7: a tenant never sees another tenant's rows, also with 50 requests at the same time, inside `$transaction` and in raw SQL.

## License

MIT
