# @node-tenant/tenant-prisma

> Prisma support for `@node-tenant/tenant`. It filters your Prisma queries by tenant.

> ⚠️ **Preview — coming soon.** This package is not released yet. Don't use it in production.
> For a stable setup today, use the [MongoDB quick start](../../README.md#5-minute-quick-start).

## What it does

**Multi-tenancy** = ek hi app se kai customers (tenants) ko serve karna, har customer ka data alag.
This package adds the current tenant to every Prisma query. A tenant never sees another tenant's rows.

| Term | Meaning (one line) |
|---|---|
| **Tenant** | One customer of your app, e.g. "Acme Corp". |
| **Scoped client** | A Prisma client that adds the current tenant to every query. |
| **`tenantId` column** | The column that says which tenant owns a row. |
| **Global table** | A table without `tenantId`, shared by all tenants (e.g. countries). |

## Setup (Express + Prisma + PostgreSQL)

```
my-tenant-app/
├── prisma/schema.prisma
├── db.js
├── tenant.js
└── server.js
```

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

**Yahan kya hua?** `tenantId` says which tenant owns each user. You never fill it yourself.

```js
// db.js — PostgreSQL se Prisma ka connection (DATABASE_URL .env file me)
import { PrismaClient } from '@prisma/client';
import { createTenantIdClient } from '@node-tenant/tenant-prisma';

export const prisma = new PrismaClient();      // tenant list ke liye (tenant.js)
export const db = createTenantIdClient(prisma); // app data ke liye — har query sirf current tenant ki
```

**Yahan kya hua?** `db` is a scoped client. Use `db` for app data. `prisma` stays unfiltered for the tenant list.

```js
// tenant.js — yahi aapka poora multi-tenant setup hai
import { createTenant } from '@node-tenant/tenant-core';
import { createPrismaStorage } from '@node-tenant/tenant-storage-prisma';
import { prisma } from './db.js';

export const tenant = createTenant({
  strategy: 'tenantId',                 // ek database, har row me tenantId
  resolver: 'subdomain',                // acme.localhost → tenant "acme"
  storage: createPrismaStorage(prisma), // tenants ki list "tenants" table me
});
```

**Yahan kya hua?** Tenants are saved in the `tenants` table. `@node-tenant/tenant-storage-prisma` is also a preview.

The full app (`server.js` with `POST /tenants`, `POST /users`, `GET /users`) is in [`examples/express-prisma-postgres`](../../examples/express-prisma-postgres).

## Using `db`

```js
import { db } from './db.js';
import { tenant } from './tenant.js';

// Acme me ek user banao — tenantId apne aap lagega
await tenant.runAsTenant('acme', async () => {
  await db.user.create({ data: { name: 'Rahul', email: 'rahul@acme.com' } });
});

// Har tenant sirf apne users dekhta hai
for (const slug of ['acme', 'globex']) {
  await tenant.runAsTenant(slug, async () => {
    console.log(slug, await db.user.findMany({ select: { name: true } }));
  });
}
// Output:
// acme [ { name: 'Rahul' } ]
// globex []
```

**Yahan kya hua?** Rahul got Acme's `tenantId`. Globex asked for users and got none. Inside a request, `tenant.middleware()` sets the tenant for you.

Writing another tenant's id is refused:

```js
import { db } from './db.js';
import { tenant } from './tenant.js';

// Acme, Globex ke naam se data likhne ki koshish karta hai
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

**Yahan kya hua?** Acme tried to save a user for Globex. The scoped client stopped it.

Reading by id is filtered too:

```js
import { prisma, db } from './db.js';
import { tenant } from './tenant.js';

// Rahul ki id pata hai — kya Globex usse padh sakta hai?
const rahul = await prisma.user.findFirst({ where: { name: 'Rahul' } });
await tenant.runAsTenant('globex', async () => {
  console.log(await db.user.findUnique({ where: { id: rahul.id } }));
});
// Output: null
```

**Yahan kya hua?** Globex knew Rahul's id. It still got `null`.

Delete a tenant together with its data:

```js
import './db.js';
import { tenant } from './tenant.js';

// Acme aur uska saara data (users, ...) ek saath hatao
const result = await tenant.deleteTenant('acme', { deleteData: true });
console.log(result.deletedDocuments);
// Output: 1
```

**Yahan kya hua?** Rahul was deleted, then the Acme tenant. Child tables are deleted before parent tables.

## What is filtered

| Operation | What happens |
|---|---|
| `findMany`, `findFirst`, `findUnique` (+ `OrThrow`), `count`, `aggregate`, `groupBy` | Adds the current tenant to `where`. The current tenant always wins. |
| `create`, `createMany`, `createManyAndReturn` | Sets `tenantId`. Another tenant's id throws. |
| `update`, `updateMany`, `upsert`, `delete`, `deleteMany` | Only the current tenant's rows. Changing `tenantId` throws. |
| Nested `create` / `connect` / `connectOrCreate` | Children get the tenant. Connecting another tenant's row throws. |
| Interactive `db.$transaction(async (tx) => …)` | `tx` is filtered too. |
| Any query without a tenant | Throws. |
| Tables without `tenantId`, and the tenant list tables | Never filtered. |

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

**Yahan kya hua?** Each tenant gets its own client and connections. Without `getClient`, it throws.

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

**Yahan kya hua?** Both settings point to the tenant's schema, so every query stays inside it.

Tested on PostgreSQL 16 with Prisma 5, 6 and 7: a tenant never sees another tenant's rows, also with 50 requests at the same time, inside `$transaction` and in raw SQL.

## License

MIT
