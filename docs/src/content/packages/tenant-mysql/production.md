# Production: security, testing, performance


## Security and data isolation

**Simple explanation:** `tenant.db()` is safe by default. Your own SQL is your job.

```js
import { createTenant } from '@node-tenant/tenant-core';
import { createMysqlAdapter } from '@node-tenant/tenant-mysql';

const tenant = createTenant({ adapter: createMysqlAdapter({ connection: 'mysql://user:pass@localhost:3306/myapp' }) });
await tenant.ensureTenant({ name: 'Acme Corp', slug: 'acme' });

await tenant.runAsTenant('acme', async () => {
  await tenant.db('users').insert({ name: "Robert'); DROP TABLE users;--" });
  console.log(await tenant.db('users').count());
});
await tenant.close();
// Output: 1
```

**What happened here?** The dangerous name was saved as plain text. The adapter never puts values into the SQL text.

**Upgrade to 0.2.4 or later.** With 0.2.3 and `mysql2` 3.16.3 or older, an object passed as an id (from a JSON body) is read as SQL and can change or delete every tenant row.

**Database tenants (0.2.4+):** each database holds the tenant's id in the table `_tenant_owner`. A database that already exists is not used, and another tenant's is never dropped. Still give every environment (production, staging) its own `dbPrefix` or server: databases made before 0.2.4 have no mark until `ensureTenant()` runs for their tenant. `deleteTenant()` waits at most 30 s for an open transaction on the database.

Checklist:

- [ ] Add `tenant_id` to every own query with the `tenantId` strategy.
- [ ] Use `?` parameters for values, never string building.
- [ ] Give the app its own database user, not `root`.
- [ ] Use TLS when the database is on another machine.
- [ ] Check in your app that the user belongs to the tenant.
- [ ] Make a backup before `deleteTenant()`.

### Common Mistakes

- Taking a table or schema name from user input. Parameters do not protect names.
- Letting users upload migration files. They run with full rights.

### Advanced notes

All tenants use the same database login, also with `database`. It protects against forgotten filters, not against a stolen login.

## Testing guide

**Simple explanation:** Use a test database and a random prefix. Delete the tenants after the test.

```js
// isolation.test.js
import { afterAll, expect, it } from 'vitest';
import { createTenant } from '@node-tenant/tenant-core';
import { createMysqlAdapter } from '@node-tenant/tenant-mysql';

const run = `t${Date.now()}_`;
const tenant = createTenant({
  strategy: 'database',
  adapter: createMysqlAdapter({ connection: process.env.TEST_DATABASE_URL, dbPrefix: run }),
});
const slugs = [`${run}acme`, `${run}globex`];

afterAll(async () => {
  for (const slug of slugs) await tenant.deleteTenant(slug, { deleteData: true }); // drops their databases
  await tenant.close();
});

it('keeps tenants apart', async () => {
  for (const slug of slugs) await tenant.addTenant({ name: slug, slug });
  await tenant.runAsTenant(slugs[0], () => tenant.db('users').insert({ name: 'Rahul' }));
  expect(await tenant.runAsTenant(slugs[1], () => tenant.db('users').count())).toBe(0);
});
```

```bash
TEST_DATABASE_URL="mysql://user:pass@localhost:3306/myapp" npx vitest run
```

**What happened here?** The test made its own databases and dropped them again.

### Common Mistakes

- Pointing the test at your real database. `deleteTenant()` drops things.

### Advanced notes

Tests without a database: [memory adapter](../tenant-core/production.md#testing-guide). It does not check your own SQL.

## Performance and limits

**Simple explanation:** `tenant.db()` is made for simple reads and writes. For big tables, use your own tables with indexes.

```sql
-- migrations/002_index_invoices.sql
CREATE INDEX invoices_amount_idx ON invoices (amount);
```

**What happened here?** Every tenant gets the index with the next `migrateAll()`. With `tenantId`, start the index with `tenant_id`.

| Limit | Value |
|---|---|
| Filters in `tenant.db()` | Equality only |
| Index on fields of `tenant.db()` | None. Only `id` and `tenant_id` have one. |
| Connections per pool | 10, or `connectionLimit` in the connection string |
| Pools | Main + one per `database` tenant |
| Length of prefix + slug | 63 characters |

TODO: [benchmark numbers — the repository has none]

### Common Mistakes

- Many `database` tenants on a small server. Each has its own pool. Check the connection limit of your server.
- Updating thousands of documents with one `update()`. It changes them one by one, in one transaction.

### Advanced notes

Reads per request for finding the tenant: [tenant-core: Performance](../tenant-core/production.md#performance-and-limits).
