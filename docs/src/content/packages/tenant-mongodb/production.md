# Production: security, testing, performance


## Security and data isolation

**Simple explanation:** `tenant.db()` is safe by default. Native queries are your job.

```js
import { createTenant } from '@node-tenant/tenant-core';
import { createMongoAdapter } from '@node-tenant/tenant-mongodb';

const tenant = createTenant({ adapter: createMongoAdapter({ connection: 'mongodb://localhost:27017/myapp' }) });
await tenant.ensureTenant({ name: 'Acme Corp', slug: 'acme' });

await tenant.runAsTenant('acme', async () => {
  try {
    await tenant.db('users').find({ tenantId: 'someone-else' });
  } catch (err) {
    console.log(err.message);
  }
});
await tenant.close();
// Output: [tenant] "tenantId" is reserved — the adapter sets it for you.
```

**What happened here?** Nobody can ask `tenant.db()` for another tenant.

Checklist:

- [ ] Use `adapter.scope()` in every native query with the `tenantId` strategy.
- [ ] Turn on login for MongoDB, and do not open it to the internet.
- [ ] Check in your app that the user belongs to the tenant.
- [ ] Check the type of user input in native queries: `{ email: req.body.email }` can contain an object such as `{ $ne: null }`. `tenant.db()` refuses such values; your own queries do not.
- [ ] Don't rename the slug of a tenant with its own database (`updateTenant()` refuses it). Deletes are not coordinated between servers: stop the tenant's traffic before you delete it.
- [ ] Use `null`, not `undefined`, to find documents without a field. `undefined` matches nothing.
- [ ] Make a backup before `deleteTenant()`.

### Common Mistakes

- Using `$lookup` without a tenant condition. It can read documents of other tenants.

### Advanced notes

The `database` strategy uses one login for all databases. It protects against forgotten filters, not against a stolen login.

## Testing guide

**Simple explanation:** Use a random prefix and database name. Delete them after the test.

```js
// isolation.test.js
import { afterAll, expect, it } from 'vitest';
import { createTenant } from '@node-tenant/tenant-core';
import { createMongoAdapter } from '@node-tenant/tenant-mongodb';

const run = `t${Date.now()}`;
const tenant = createTenant({
  strategy: 'database',
  adapter: createMongoAdapter({ connection: `mongodb://localhost:27017/${run}`, dbPrefix: `${run}_` }),
});

afterAll(async () => {
  for (const one of await tenant.listTenants()) await tenant.deleteTenant(one.id, { deleteData: true }); // drops their databases
  await tenant.close();
});

it('keeps tenants apart', async () => {
  await tenant.addTenant({ name: 'Acme', slug: 'acme' });
  await tenant.addTenant({ name: 'Globex', slug: 'globex' });
  await tenant.runAsTenant('acme', () => tenant.db('users').insert({ name: 'Rahul' }));
  expect(await tenant.runAsTenant('globex', () => tenant.db('users').count())).toBe(0);
});
```

```bash
npx vitest run
```

**What happened here?** The test used its own databases, so it cannot touch real data.

### Common Mistakes

- Testing with the default prefix on a shared server. `deleteTenant()` could drop a real `tenant_acme`.

### Advanced notes

- The small control database of the test stays. Drop it with your own client.
- Tests without MongoDB: [memory adapter](../tenant-core/production.md#testing-guide).

## Performance and limits

**Simple explanation:** Search by fields that have an index. Put `tenantId` first in every index.

```js
import { createTenant } from '@node-tenant/tenant-core';
import { createMongoAdapter } from '@node-tenant/tenant-mongodb';

const adapter = createMongoAdapter({ connection: 'mongodb://localhost:27017/myapp' });
const tenant = createTenant({ adapter });
const acme = await tenant.ensureTenant({ name: 'Acme Corp', slug: 'acme' });

const db = await adapter.switchTo(acme);
console.log(await db.collection('orders').createIndex({ tenantId: 1, status: 1 }));
await tenant.close();
// Output: tenantId_1_status_1
```

**What happened here?** The index finds "open orders of Acme" without reading other tenants.

| Limit | Value |
|---|---|
| Filters in `tenant.db()` | Equality only |
| Transactions in `tenant.db()` | Not available |
| Default pool size | Set by the MongoDB driver. Change it with `maxPoolSize`. |

TODO: [benchmark numbers — the repository has none]

### Common Mistakes

- Thousands of tenants with the `database` strategy. Every collection and index costs memory on the server.

### Advanced notes

Reads per request for finding the tenant: [tenant-core: Performance](../tenant-core/production.md#performance-and-limits).
