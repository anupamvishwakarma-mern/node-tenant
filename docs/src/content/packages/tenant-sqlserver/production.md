# Production: security, testing, performance


## Security and data isolation

**Simple explanation:** `tenant.db()` is safe by default. Your own SQL is your job.

```js
import { createTenant } from '@node-tenant/tenant-core';
import { createSqlServerAdapter } from '@node-tenant/tenant-sqlserver';

const tenant = createTenant({ adapter: createSqlServerAdapter({ connection: 'mssql://user:pass@localhost:1433/myapp?encrypt=false' }) });
await tenant.ensureTenant({ name: 'Acme Corp', slug: 'acme' });

await tenant.runAsTenant('acme', async () => {
  await tenant.db('users').insert({ name: "Robert'); DROP TABLE users;--" });
  console.log(await tenant.db('users').count());
});
await tenant.close();
// Output: 1
```

**What happened here?** The dangerous name was saved as plain text. The adapter never puts values into the SQL text.

**Schemas and databases (0.2.4+):**

- Each new tenant schema / database is marked with its tenant (extended property `node_tenant_owner`). A marked one is never used or dropped for another tenant, also when two apps share one server.
- A schema / database that exists without a mark is refused for a new tenant. Set `adoptExisting: true` only if it is really this tenant's.
- Those made by 0.2.3 and older have no mark until the tenant is used with `ensureTenant()`. If two apps (such as staging and production) may share one, give each its own `dbPrefix` or server, and check before you delete.
- `deleteTenant()` also drops procedures, functions, types and sequences of the tenant's schema.

Checklist:

- [ ] Add `tenant_id` to every own query with the `tenantId` strategy.
- [ ] Use `@name` parameters for values, never string building.
- [ ] Give the app its own database user, not `sa`.
- [ ] Use TLS when the database is on another machine.
- [ ] Check in your app that the user belongs to the tenant.
- [ ] Make a backup before `deleteTenant()`.

### Common Mistakes

- Taking a table or schema name from user input. Parameters do not protect names.
- Letting users upload migration files. They run with full rights.

### Advanced notes

All tenants use the same database login, also with `schema` and `database`. It protects against forgotten filters, not against a stolen login.

## Testing guide

**Simple explanation:** Use a test database and a random prefix. Delete the tenants after the test.

```js
// isolation.test.js
import { afterAll, expect, it } from 'vitest';
import { createTenant } from '@node-tenant/tenant-core';
import { createSqlServerAdapter } from '@node-tenant/tenant-sqlserver';

const run = `t${Date.now()}_`;
const tenant = createTenant({
  strategy: 'database',
  adapter: createSqlServerAdapter({ connection: process.env.TEST_DATABASE_URL, dbPrefix: run }),
});
const slugs = [`${run}acme`, `${run}globex`];

afterAll(async () => {
  for (const slug of slugs) await tenant.deleteTenant(slug); // drops their databases
  await tenant.close();
});

it('keeps tenants apart', async () => {
  for (const slug of slugs) await tenant.addTenant({ name: slug, slug });
  await tenant.runAsTenant(slugs[0], () => tenant.db('users').insert({ name: 'Rahul' }));
  expect(await tenant.runAsTenant(slugs[1], () => tenant.db('users').count())).toBe(0);
});
```

```bash
TEST_DATABASE_URL="mssql://user:pass@localhost:1433/myapp?encrypt=false" npx vitest run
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
| Connections per pool | 10 (no option) |
| Pools | Main + one per `database` tenant |
| Length of prefix + slug | 63 characters |

TODO: [benchmark numbers — the repository has none]

### Common Mistakes

- Many `database` tenants on a small server. Each has its own pool. Check the connection limit of your server.
- Updating thousands of documents with one `update()`. It changes them one by one, in one transaction.

### Advanced notes

Reads per request for finding the tenant: [tenant-core: Performance](../tenant-core/production.md#performance-and-limits).
