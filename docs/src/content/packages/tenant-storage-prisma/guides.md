# Guides


## Use it with other packages

**Simple explanation:** Two Prisma packages work together. This one keeps the list. `tenant-prisma` filters the data.

```js
import express from 'express';
import { createTenant } from '@node-tenant/tenant-core';
import { createTenantIdClient } from '@node-tenant/tenant-prisma';
import { createPrismaStorage } from '@node-tenant/tenant-storage-prisma';
import { prisma } from './db.js';

const tenant = createTenant({ resolver: 'subdomain', storage: createPrismaStorage(prisma) }); // plain client
const scoped = createTenantIdClient(prisma);                                                  // filtered client

const app = express();
app.use(tenant.middleware());
app.get('/users', async (req, res) => res.json(await scoped.user.findMany()));
app.listen(3000);
```

**What happened here?** Both use one Prisma client, so there is one connection pool.

### Common Mistakes

- Passing it as `adapter`. It goes in `storage`.

### Advanced notes

`tenant.db()` and `tenant.migrate()` need an `adapter`. With Prisma, use your models and `prisma migrate`.

## Your Prisma schema

**Simple explanation:** The six models are yours after you copy them. You can add your own relations and fields with a default.

```prisma
model Tenant {
  // ... the fields from the package ...
  plan String @default("free") // your own field
}
```

Read your own field with Prisma:

```js
import { prisma } from './db.js';
import { tenant } from './tenant.js';

await tenant.addTenant({ name: 'Acme Corp', slug: 'acme', config: { plan: 'pro' } });
const row = await prisma.tenant.findUnique({ where: { slug: 'acme' } });
console.log(row.config);
// Output: { plan: 'pro' }
```

**What happened here?** This example uses `config`, which needs no schema change. It is a JSON column.

### Common Mistakes

- Removing or renaming fields. The package needs them.
- A new field without a default. `addTenant()` then fails.

### Advanced notes

`tenant.getTenant()` does not return your own fields. Read them with Prisma.

## Migrations

**Simple explanation:** The tenant tables are part of your Prisma schema. So Prisma migrates them.

| Where | Command |
|---|---|
| First try, prototypes | `npx prisma db push` |
| Development | `npx prisma migrate dev --name add_tenants` |
| Production | `npx prisma migrate deploy` |

After an update of this package, compare its `schema.prisma` with yours:

```bash
git diff --no-index prisma/schema.prisma node_modules/@node-tenant/tenant-storage-prisma/schema.prisma
```

**What happened here?** You see changed models. Copy the changes, then create a migration.

### Common Mistakes

- `prisma db push` in production. It can ask to delete data.

### Advanced notes

`tenant.migrate()` is for the SQL adapters. It throws here.

## Transactions and connections

**Simple explanation:** The storage uses your client and its pool. It does not join your transactions.

```js
import { prisma } from './db.js';

process.once('SIGTERM', async () => {
  await prisma.$disconnect(); // you opened it, you close it
  process.exit(0);
});
```

**What happened here?** The app gave its connections back.

### Common Mistakes

- Calling `tenant.addTenant()` inside `prisma.$transaction()` and expecting a rollback. It runs outside.
- A new `PrismaClient` in every request. Create one in `db.js`.

### Advanced notes

Writing the tenant and writing its audit log are two steps. If the second one fails, the tenant exists and the call throws.

## Background jobs, queues and cache

**Simple explanation:** Workers read the same tenant list with the same code.

```js
import { tenant } from './tenant.js';

for (const slug of ['acme', 'globex']) await tenant.ensureTenant({ name: slug, slug });

for (const one of await tenant.listTenants({ status: 'active' })) {
  await tenant.runAsTenant(one.id, async () => console.log('nightly job for', one.slug));
}
// Output:
// nightly job for acme
// nightly job for globex
```

**What happened here?** The worker ran one job for each active tenant.

See [tenant-core: jobs](../tenant-core/guides.md#background-jobs-and-queues) and [cache](../tenant-core/guides.md#cache).

### Common Mistakes

- Leaving out the `status` filter. Paused tenants would be included.

### Advanced notes

`listTenants()` has no paging. For very long lists, read `prisma.tenant` in parts.
