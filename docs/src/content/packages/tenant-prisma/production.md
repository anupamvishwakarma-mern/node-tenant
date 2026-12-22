# Production: security, testing, performance


## Security and data isolation

**Simple explanation:** The scoped client protects normal queries. Know the few places it can't reach.

| Not filtered | What to do |
|---|---|
| `$queryRaw`, `$executeRaw` | Add `"tenantId"` yourself |
| `findRaw`, `aggregateRaw` (MongoDB) | The scoped client refuses them. Use the plain client and add `tenantId` yourself |
| The plain `prisma` client | Use it for the tenant list only |
| Rows of tables without `tenantId` | Check that they are really shared |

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
| Clients kept by `useTenantPrisma()` | No limit, never closed on their own |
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
