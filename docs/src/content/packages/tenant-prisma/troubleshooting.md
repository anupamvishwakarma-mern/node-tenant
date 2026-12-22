# Troubleshooting, FAQ and upgrading


## Common errors

**Simple explanation:** Find your message, then try the fix.

| Message | Why | Fix |
|---|---|---|
| `... ran without a tenant context` | No tenant | Put the route after `tenant.middleware()`, or use `runAsTenant()`. |
| `Refusing to write tenantId` | Data of another tenant | Remove `tenantId` from your data. |
| `no model has a "tenantId" field` | No tenant table yet, or another name | Add the column, or set `field`. Run `npx prisma generate`. |
| `@prisma/client did not initialize yet` | The client is not generated | `npx prisma generate` |
| `needs options.getClient(key)` | A `schema` or `database` tenant | Pass [`getClient`](guides.md#one-schema-or-database-per-tenant). |
| `Refusing to link to a ... that belongs to another tenant` | A foreign key such as `authorId` points to another tenant's row | Check the id that your user sent. Return 404. |
| `Refusing a filter on another tenantId` | The filter has the id of another tenant, `null`, or a condition such as `not` | Remove `tenantId` from the filter. For another tenant, use `tenant.runAsTenant(id, fn)`. For all tenants, use the plain client in an admin script. |
| `Refusing to change tenantId through ...` | `tenant: { connect }` with another tenant | Remove it. The client sets the tenant. |
| `Refusing to sort ... by ...` | The order of a shared table would depend on every tenant's rows | Sort by a column of the table itself. |
| `another tenant's row already uses it` | A one-to-one link to a shared row is taken | Choose another row. |
| `Refusing to connect` in `$transaction([...])` | The row is created in the same array, so the check cannot see it | Use `$transaction(async (tx) => …)`, or write the id as a column. |
| A required relation is `null` | Old data points to another tenant's row | [Find and repair the rows](production.md#advanced-notes-2). |
| `P2003` in `deleteTenant()` | A global table points to the tenant's rows | Delete those rows first. |
| `P2025` in `update` or `delete` | The row does not exist **for this tenant** | Check the tenant. Return 404. |
| npm `ERESOLVE` with `@prisma/client` | Prisma 8 | Install `@prisma/client@6 prisma@6`. |

See the real SQL:

```js
import { PrismaClient } from '@prisma/client';

export const prisma = new PrismaClient({ log: ['query'] }); // look for "tenantId" in each query
```

**What happened here?** Prisma prints every query. Remove this in production.

### Common Mistakes

- Switching to the plain `prisma` client to remove an error.

### Advanced notes

Two copies of `tenant-core` also give the first error. Check with `npm ls @node-tenant/tenant-core`.

## FAQ

**Simple explanation:** Short answers to common questions.

**Why does TypeScript ask for `tenantId`?** Prisma's types don't know about the filter. Pass `tenantId: tenant.currentOrThrow().id`.

**How can an admin see all tenants?** Loop over the tenants:

```js
import { db } from './db.js';
import { tenant } from './tenant.js';

for (const one of await tenant.listTenants()) {
  console.log(one.slug, await tenant.runAsTenant(one.id, () => db.user.count()));
}
// Output:
// acme 0
// globex 0
```

**Does it work with MySQL, SQLite or SQL Server?** The filter is tested on SQLite and PostgreSQL. TODO: [status on MySQL and SQL Server]

**When will Prisma 8 work?** TODO: [Prisma 8 support: planned or not?]

### Common Mistakes

- Returning a Prisma query from `runAsTenant()` inside an object. It runs later, without a tenant. Use `await`.

### Advanced notes

Prisma queries start when you `await` them. `runAsTenant(id, () => db.user.count())` is fine, because it awaits the result inside.

## Upgrading

**Simple explanation:** Update all `@node-tenant` packages at the same time. They must use the same `tenant-core`.

```bash
npm install @node-tenant/tenant-core@latest @node-tenant/tenant-prisma@latest
npm ls @node-tenant/tenant-core
```

| Version | What changed |
|---|---|
| 0.3.0 | **Security update** for 0.2.1 and older. Relations stay inside one tenant, also with plain ids such as `authorId`: see [Relations](concepts.md#relations-between-tables), and [check your existing links once](production.md#advanced-notes-2). `updateManyAndReturn` is filtered. `connect` works for rows created in the same transaction. `findRaw`, `aggregateRaw`, and sorting a shared table by tenant rows are refused. A filter with another `tenantId` throws. Older versions ran it for the current tenant, so remove `tenantId` from your filters. |
| 0.2.0 | First full release. `deleteTenant(..., { deleteData: true })` works on Prisma 7. |

**To get 0.3.0**, run `npm install @node-tenant/tenant-prisma@latest`. `npm update` does not install it, because `^0.2.1` does not accept `0.3.0`. Run your tests after the update: filters on another tenant, and links to its rows, throw.

Slug rules and other changes in the core: [tenant-core: Upgrading](../tenant-core/troubleshooting.md#upgrading). Full history: [Changelog](/docs/changelog).

### Common Mistakes

- Updating only one package. You can end up with two copies of `tenant-core`, and the tenant gets lost between them.

### Advanced notes

In `0.x` versions, a minor update can change behaviour. Read the changelog before you update.

## Missing info / TODO list

- TODO: [minimum Node.js version for this package — `package.json` has no `engines` field]
- TODO: [status: stable or beta]
- TODO: [support email or link]
- TODO: [contributing guide — the repository has no `CONTRIBUTING.md`]
- TODO: [benchmark numbers]
- TODO: [public docs address]
- TODO: [status on MySQL and SQL Server]
- TODO: [Prisma 8 support: planned or not?]
