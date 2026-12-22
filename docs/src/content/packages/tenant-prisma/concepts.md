# Concepts


The big ideas live in [tenant-core: Concepts](../tenant-core/concepts.md). This page shows what they mean in Prisma.

**Terms**

| Term | Meaning (one line) |
|---|---|
| Tenant | One customer of your app, e.g. "Acme Corp". |
| Scoped client | A Prisma client that adds the current tenant to every query. |
| `tenantId` column | The column that says which tenant owns a row. |
| Global table | A table without `tenantId`, shared by all tenants (e.g. countries). |

## Tenancy model and isolation

**Simple explanation:** With `tenantId`, all tenants share the tables, and a filter keeps them apart. With `schema` or `database`, each tenant has its own Prisma client.

| Strategy | Function | Clients |
|---|---|---|
| `tenantId` | `createTenantIdClient(prisma)` | One for all. **Start here.** |
| `schema`, `database` | `useTenantPrisma(prisma, { getClient })` | One per tenant |

What the scoped client does:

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

### Relations between tables

**Simple explanation:** A row can point to another row, such as a post to its author. The scoped client makes sure that both belong to the same tenant.

- **Writing:** `authorId` and `connect` are checked before the write. An id of another tenant throws `Refusing to link to a User that belongs to another tenant.`
- **Reading:** if old data already points to another tenant's row, that relation is `null`. This can also happen for a required relation, although its TypeScript type is not `null`.
- **Shared tables:** a table without `tenantId` can point to tenant rows. `db.badge.findMany()` needs no tenant. `db.badge.findMany({ include: { user: true } })` needs one, and shows only that tenant's users.
- **`set` on a shared table** throws for tenant rows, because it would unlink the rows of other tenants. Use `connect` and `disconnect`.
- **The tenant as a relation:** with `tenant Tenant @relation(fields: [tenantId], …)`, only the current tenant can be connected. `db.tenant.update({ data: { accounts: { create } } })` works for the current tenant only.
- **Sorting:** a shared table can't be sorted by its tenant rows. The order would show data of other tenants.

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

### Common Mistakes

- Forgetting the `tenantId` column in a new model. Nothing warns you, and all tenants share the table.
- Using `prisma` where you meant `db`.

### Advanced notes

Tested on PostgreSQL 16 with Prisma 5, 6 and 7: a tenant never sees another tenant's rows, also with 50 requests at the same time, inside `$transaction` and in raw SQL (raw SQL: for the `schema` strategy).

## Tenant identification

**Simple explanation:** This package does not find the tenant. It asks `tenant-core`: "who is it now?"

```js
import { tenant } from './tenant.js';

const acme = await tenant.getTenant('acme');
const found = await tenant.resolver({ hostname: 'acme.localhost' });
console.log(found.tenantId === acme.id);
// Output: true
```

**What happened here?** The resolver turned an address into a tenant id. The scoped client uses that id.

All resolvers: [tenant-core: Tenant identification](../tenant-core/concepts.md#tenant-identification).

### Common Mistakes

- Using `db` in a middleware **above** `tenant.middleware()`. There is no tenant yet, so the query throws.

### Advanced notes

Login needs users before the tenant is known? Put that lookup on the plain `prisma` client, in one small file.

## Tenant lifecycle

**Simple explanation:** You create a tenant, use it, pause it, delete it. The scoped client helps with the last step.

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

### Common Mistakes

- A script that deletes tenants but never creates the scoped client. Import `db.js` there, or no rows are deleted.
- Leaving out `deleteData: true`. The rows then stay without an owner.

### Advanced notes

- `deleteWithTenant: false` keeps the data. See [Configuration](configuration.md#createtenantidclient-options).
- With `schema` and `database`, this package creates and drops nothing. See [the guide](guides.md#one-schema-or-database-per-tenant).

## The current tenant (context)

**Simple explanation:** The client reads the tenant for each query. No tenant means an error, not all data.

```js
import { db } from './db.js';

try {
  await db.user.findMany(); // no request, no runAsTenant()
} catch (err) {
  console.log(err.message.includes('ran without a tenant context'));
}
// Output: true
```

**What happened here?** The scoped client refused to return everyone's rows.

### Common Mistakes

- Creating a new scoped client for each request. One `db` works for all tenants.

### Advanced notes

More: [tenant-core: context](../tenant-core/concepts.md#the-current-tenant-context).
