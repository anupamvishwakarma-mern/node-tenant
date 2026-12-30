# Production: security, testing, performance


## Security and data isolation

**Simple explanation:** The scoped client protects normal queries. Know the few places it can't reach.

| Not filtered | What to do |
|---|---|
| `$queryRaw`, `$executeRaw` | Add `"tenantId"` yourself |
| `findRaw`, `aggregateRaw` (MongoDB) | The scoped client refuses them. Use the plain client and add `tenantId` yourself |
| The plain `prisma` client | Use it for the tenant list only |
| Rows of tables without `tenantId` | Check that they are really shared. Deleting one can cascade into other tenants' rows |
| `db.$parent` | Do not use it: it is the plain client |

**`schema` and `database` strategies (0.3.2+):**

- Drop or rename a tenant's schema / database when you delete the tenant. The package never does, and a new tenant with the same slug would see the old rows. In a running process it is refused; after a restart the package can't know.
- The slugs `public`, `information_schema` and `pg_…` are refused. With 0.3.1 and older, a tenant named `public` reads the shared tables: set `schemaPrefix` or update.
- `deleteData: true` does not delete these rows. It prints a warning.
- After deleting a tenant, call `disconnectTenantPrisma(prisma, slug)`. With a `schemaPrefix`, pass the full name, such as `app_acme`.

A query runs for the tenant that **awaits** it, so `await` it inside the same `runAsTenant()`.

In a worker script, call `createTenantIdClient(prisma)` before `deleteTenant(id, { deleteData: true })`. Since 0.3.2 it fails otherwise; before, it deleted no rows.

Find your shared tables:

```js
import { Prisma } from '@prisma/client';
import { CONTROL_LAYER_MODELS } from '@node-tenant/tenant-prisma';

const known = new Set(CONTROL_LAYER_MODELS);
const shared = Prisma.dmmf.datamodel.models
  .filter((model) => !known.has(model.name) && !model.fields.some((field) => field.name === 'tenantId'))
  .map((model) => model.name);
console.log(shared);
// Output: []
```

**What happened here?** Every table of the example has `tenantId`. Put this check in a test, with your list of allowed names.

Checklist:

- [ ] Export `prisma` only where it is needed.
- [ ] Check that the user belongs to the tenant.
- [ ] Check the type of user input before you use it in `where`.
- [ ] Make a backup before `deleteTenant()`.

### Common Mistakes

- Passing `req.body` directly to `create({ data })`. Pick the fields you expect.

### Advanced notes

PostgreSQL has Row Level Security as a second safety net. This package does not set it up.

## Testing guide

**Simple explanation:** Write as one tenant, read as another. The answer must be empty.

<!-- run-only -->
```js
// isolation.test.js
import { afterAll, expect, it } from 'vitest';
import { db, prisma } from './db.js';
import { tenant } from './tenant.js';

const a = `a${Date.now()}`;
const b = `b${Date.now()}`;

afterAll(async () => {
  for (const slug of [a, b]) await tenant.deleteTenant(slug, { deleteData: true });
  await prisma.$disconnect();
});

it('keeps tenants apart', async () => {
  for (const slug of [a, b]) await tenant.addTenant({ name: slug, slug });
  await tenant.runAsTenant(a, async () => {
    await db.user.create({ data: { name: 'Rahul', email: 'rahul@acme.com' } });
  });
  expect(await tenant.runAsTenant(b, () => db.user.count())).toBe(0);
});
```

```bash
DATABASE_URL="postgresql://user:pass@localhost:5432/myapp_test" npx prisma db push
DATABASE_URL="postgresql://user:pass@localhost:5432/myapp_test" npx vitest run
```

**What happened here?** The test used a test database and removed its tenants.

### Common Mistakes

- Running tests on your real database.

### Advanced notes

Add one such test for each model with raw SQL.

## Performance and limits

**Simple explanation:** Every query now filters by `tenantId`. Put it first in your indexes.

```prisma
model Order {
  id        String   @id @default(cuid())
  tenantId  String
  status    String
  createdAt DateTime @default(now())

  @@index([tenantId, status, createdAt])
}
```

**What happened here?** The index finds "open orders of Acme" without reading other tenants.

| Limit | Value |
|---|---|
| Clients kept by `useTenantPrisma()` | No limit unless you set `maxClients` (0.3.2+) |
| Prisma versions | 5, 6, 7 |

TODO: [benchmark numbers — the repository has none]

### Common Mistakes

- One client per tenant for thousands of tenants. Each has its own connections. Use `tenantId`.

### Advanced notes

`connect`, and a foreign key such as `authorId`, need one extra query for the check. `createMany` checks up to 2,000 ids in one query. A compound key that contains `tenantId` needs no check, because it cannot point to another tenant.

**Check your existing links once.** Version 0.3.0 checks foreign keys when you write. For data written with an older version, run this once for each relation, with your own table names. No rows means that all is well:

```sql
SELECT p."id" FROM "Post" p JOIN "User" u ON u."id" = p."authorId" WHERE p."tenantId" <> u."tenantId";
```
