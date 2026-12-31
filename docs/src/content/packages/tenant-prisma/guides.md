# Guides


## Use it with other packages

**Simple explanation:** Core finds the tenant, storage-prisma keeps the list, this package filters the rows.

| Package | Its job |
|---|---|
| [`tenant-core`](/docs/tenant-core) | Finds the tenant |
| [`tenant-storage-prisma`](/docs/tenant-storage-prisma) | Saves the list of tenants |
| `tenant-prisma` | Filters your queries |
| [`tenant-express`](/docs/tenant-express) | Optional |

The complete Express app is in the [Quick Start](getting-started.md#quick-start). In a service, you need no tenant parameter:

```js
import { db } from './db.js';
import { tenant } from './tenant.js';

function countUsers() {
  return db.user.count(); // knows the tenant by itself
}

await tenant.runAsTenant('acme', async () => {
  await db.user.create({ data: { name: 'Rahul', email: 'rahul@acme.com' } });
  console.log(await countUsers());
});
// Output: 1
```

**What happened here?** `countUsers()` counted Acme's users only.

### Common Mistakes

- Using `tenant-postgres` and Prisma for the same tables. Pick one.

### Advanced notes

`tenant.db()` does not exist in this setup. Your Prisma models replace it.

## Models and schema

**Simple explanation:** Tenant data gets a `tenantId` column. Shared data does not.

```prisma
model Customer {
  id       String  @id @default(cuid())
  tenantId String
  email    String
  orders   Order[]

  @@unique([tenantId, email]) // unique inside one tenant
}

model Order {
  id         String   @id @default(cuid())
  tenantId   String
  customerId String
  customer   Customer @relation(fields: [customerId], references: [id])

  @@index([tenantId, customerId])
}

model Country { // no tenantId: shared by all tenants
  code String @id
  name String
}
```

**What happened here?** Two tenants can have the same customer email. One tenant can't have it twice.

### Common Mistakes

- `email String @unique`. It is unique over **all** tenants.
- Child tables without `tenantId`. Put it on every tenant table, not only on the parent.

### Advanced notes

**TypeScript:** Prisma's types still ask for `tenantId` in `create`. Pass the current one: `tenantId: tenant.currentOrThrow().id`.

## Raw SQL

**Simple explanation:** Raw SQL is not filtered. Add the tenant yourself.

```js
import { db } from './db.js';
import { tenant } from './tenant.js';

for (const slug of ['acme', 'globex']) {
  await tenant.runAsTenant(slug, () => db.user.create({ data: { name: slug, email: 'a@b.com' } }));
}

await tenant.runAsTenant('acme', async () => {
  const { id } = tenant.currentOrThrow();
  console.log(await db.$queryRaw`SELECT name FROM "User" WHERE "tenantId" = ${id}`);
});
// Output: [ { name: 'acme' } ]
```

**What happened here?** Prisma sends `${id}` as a safe parameter. Without the `WHERE`, both rows would come back.

### Common Mistakes

- `$queryRawUnsafe()` with text from users. That allows SQL injection.

### Advanced notes

Keep raw queries in one folder. A reviewer can then check every `WHERE`.

## Transactions

**Simple explanation:** A transaction means "all or nothing". The filter works inside it.

```js
import { db } from './db.js';
import { tenant } from './tenant.js';

await tenant.runAsTenant('acme', async () => {
  try {
    await db.$transaction(async (tx) => {
      await tx.user.create({ data: { name: 'Rahul', email: 'rahul@acme.com' } });
      throw new Error('power cut');
    });
  } catch (err) {
    console.log(err.message);
  }
  console.log(await db.user.count());
});
// Output:
// power cut
// 0
```

**What happened here?** Rahul was created and then removed again, because the transaction did not finish.

### Common Mistakes

- Using `db` inside the callback. Use `tx`, or the query runs outside the transaction.
- `prisma.$transaction()`. That one is not filtered.

### Advanced notes

`tenant.addTenant()` never joins your transaction.

## Migrations

**Simple explanation:** Prisma handles migrations. With `tenantId`, there is one database, so nothing special is needed.

| Where | Command |
|---|---|
| Development | `npx prisma migrate dev --name add_orders` |
| Production | `npx prisma migrate deploy` |

Adding `tenantId` to a table with old rows? Give the rows an owner in the migration:

```sql
ALTER TABLE "Order" ADD COLUMN "tenantId" TEXT;
UPDATE "Order" SET "tenantId" = 'THE-ID-OF-THE-FIRST-TENANT';
ALTER TABLE "Order" ALTER COLUMN "tenantId" SET NOT NULL;
```

**What happened here?** Old rows got a tenant first. Then the column became required.

### Common Mistakes

- A required column without a value for old rows. The migration fails.

### Advanced notes

With one schema or database per tenant, run `prisma migrate deploy` once per tenant, each time with that tenant's URL.

## One schema or database per tenant

**Simple explanation:** Give each tenant its own Prisma client. `useTenantPrisma()` picks the right one.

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

You create the schema and its tables yourself, for each new tenant:

```bash
DATABASE_URL="postgresql://USER:PASSWORD@localhost:5432/my_tenant_app?schema=acme" npx prisma db push
```

**Prisma 7:** `datasourceUrl` is gone; a client gets a driver adapter. For the schema strategy, also set `search_path` on the connection. Without it, Prisma's own queries use the tenant's schema, but raw SQL (`$queryRaw`) runs in `public`.

```js
// no-check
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

### Common Mistakes

- Returning the same client for every key. Then all tenants share the data.
- `DATABASE_URL` that already contains `?`. Then add `&schema=` in place of `?schema=`.
- Expecting `deleteTenant()` to drop the schema. This package does not. Since tenant-core 0.3.4 the slug of a `schema` / `database` tenant stays taken: drop the schema, then call `tenant.manager.releaseSlug(slug)`.

### Advanced notes

- The schema is named `acme`, not `tenant_acme`. Set `schemaPrefix` for a prefix.
- Set the strategy on the tenant: `createTenant({ strategy: 'schema', ... })`.

## Connections and cleanup

**Simple explanation:** One scoped client uses the pool of your `prisma` client. Many clients mean many pools.

```js
import { prisma } from './db.js';

process.once('SIGTERM', async () => {
  await prisma.$disconnect(); // db uses the same connections
  process.exit(0);
});
```

**What happened here?** One call closed the connections of both `prisma` and `db`.

With one client per tenant, keep your own list, so that you can close them:

```js
import { PrismaClient } from '@prisma/client';

const clients = [];
export const options = {
  getClient: (key) => {
    const client = new PrismaClient({ datasourceUrl: `${process.env.DATABASE_URL}?schema=${key}&connection_limit=3` });
    clients.push(client);
    return client;
  },
};
export const closeAll = () => Promise.all(clients.map((client) => client.$disconnect()));
```

**What happened here?** Each tenant has at most 3 connections. `closeAll()` closes them all.

### Common Mistakes

- `new PrismaClient()` inside a route.

### Advanced notes

`useTenantPrisma()` keeps every client until the process ends. There is no limit and no automatic close.

## Prisma 5, 6 and 7

**Simple explanation:** Prisma 5 and 6 need no change. Prisma 7 changes three files.

| Prisma | Status | What changes |
|---|---|---|
| 5.x, 6.x | Tested (5.22, 6.19) | Nothing. Use the setup above. |
| 7.x | Tested (7.10) | 3 files: `schema.prisma`, `prisma.config.ts`, `db.js`. |
| 8 | Not supported yet | npm shows a peer dependency warning. |

Prisma 7 moved the database URL out of `schema.prisma`. A client also needs a **driver adapter** (the package that talks to the database). `tenant.js` and `server.js` stay the same.

Install the PostgreSQL driver adapter and `dotenv`:

```bash
npm install @prisma/client@7 @prisma/adapter-pg@7 dotenv
npm install -D prisma@7
```

In `prisma/schema.prisma`, remove the `url` line:

```prisma
datasource db {
  provider = "postgresql"
}
```

Add `prisma.config.ts` next to `package.json`:

```ts
// no-check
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
// no-check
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

### Common Mistakes

- Mixing versions, such as `prisma@7` with `@prisma/client@6`.

### Advanced notes

Tests for all three versions are in the repository: `packages/tenant-prisma/src/__tests__`.

## Background jobs, queues and cache

**Simple explanation:** A worker has no request. Send the tenant id with the job.

```js
import { tenantCacheKey } from '@node-tenant/tenant-core';
import { db } from './db.js';
import { tenant } from './tenant.js';

const acme = await tenant.getTenant('acme');
const job = { tenantId: acme.id, name: 'Priya' }; // from your queue

await tenant.runAsTenant(job.tenantId, async () => {
  await db.user.create({ data: { name: job.name, email: 'priya@acme.com' } });
  console.log(await db.user.count(), tenantCacheKey('users') === `tenant:${acme.id}:users`);
});
// Output: 1 true
```

**What happened here?** The job saved Priya for Acme. The cache key contains the tenant.

More: [tenant-core: jobs](../tenant-core/guides.md#background-jobs-and-queues) and [cache](../tenant-core/guides.md#cache).

### Common Mistakes

- Using the plain `prisma` client in a worker "because there is no tenant".

### Advanced notes

A caching extension for Prisma must have the tenant in its key.
