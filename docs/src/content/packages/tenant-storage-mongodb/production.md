# Production: security, testing, performance


## Security and data isolation

**Simple explanation:** The tenant list names all your customers. Protect it like your user table.

```js
import mongoose from 'mongoose';
import { createTenant } from '@node-tenant/tenant-core';
import { mongooseStorage } from '@node-tenant/tenant-storage-mongodb';

// A separate database user for the tenant list
const control = mongoose.createConnection(process.env.CONTROL_MONGO_URI);
export const tenant = createTenant({ resolver: 'subdomain', storage: mongooseStorage(control) });
```

**What happened here?** The list has its own login. A leak of the app's login does not open it.

Checklist:

- [ ] Turn on login for MongoDB, and do not open it to the internet.
- [ ] Keep the unique indexes.
- [ ] Do not store passwords or keys in `config` or `metadata`. They are saved as plain text.
- [ ] Make backups before you delete tenants.

### Common Mistakes

- Sending a full tenant record to the browser. It includes `config` and `metadata`.

### Advanced notes

`audit_logs` grows forever. Plan how long you keep it.

## Testing guide

**Simple explanation:** Use a new database name for each test run, and drop it at the end.

```js
// storage.test.js
import { afterAll, expect, it } from 'vitest';
import { MongoClient } from 'mongodb';
import { createTenant } from '@node-tenant/tenant-core';
import { createMongoStorage } from '@node-tenant/tenant-storage-mongodb';

const client = new MongoClient('mongodb://127.0.0.1:27017');
const db = client.db(`test_${Date.now()}`);
const tenant = createTenant({ storage: createMongoStorage(db) });

afterAll(async () => {
  await db.dropDatabase();
  await client.close();
});

it('refuses a slug that is used', async () => {
  await tenant.addTenant({ name: 'Acme', slug: 'acme' });
  await expect(tenant.addTenant({ name: 'Acme 2', slug: 'acme' })).rejects.toThrow('already exists');
});
```

```bash
npx vitest run
```

**What happened here?** The test used a real MongoDB and cleaned up after itself.

### Common Mistakes

- Running tests on your development database. `dropDatabase()` deletes everything in it.

### Advanced notes

For tests without MongoDB, use [`createMemoryAdapter()`](../tenant-core/production.md#testing-guide).

## Performance and limits

**Simple explanation:** The list is read on every request. Keep it fast with an index on `id`.

```js
import { MongoClient } from 'mongodb';

const client = await new MongoClient('mongodb://127.0.0.1:27017').connect();
const name = await client.db('tenant_control').collection('tenants').createIndex({ id: 1 }, { unique: true });
console.log(name);
await client.close();
// Output: id_1
```

**What happened here?** The middleware reads each tenant by `id`. The package has no index for that field, so we added one.

| Limit | Value |
|---|---|
| Paging in `listTenants()` | Not available |
| `listAuditLogs(tenantId, limit)` | Newest 100 by default |

TODO: [benchmark numbers — the repository has none]

### Common Mistakes

- Skipping the `id` index with thousands of tenants. Every request then scans the collection.

### Advanced notes

A short cache in front of the storage saves reads. See [tenant-core: Performance](../tenant-core/production.md#performance-and-limits).
