# Guides


## Use it with other packages

**Simple explanation:** This package is one of three. Core finds the tenant, storage keeps the list, `tenant-mongoose` filters your models.

```js
import express from 'express';
import mongoose from 'mongoose';
import { createTenant } from '@node-tenant/tenant-core';
import { tenantIdPlugin } from '@node-tenant/tenant-mongoose';
import { mongooseStorage } from '@node-tenant/tenant-storage-mongodb';

await mongoose.connect('mongodb://127.0.0.1:27017/my_tenant_app');

const userSchema = new mongoose.Schema({ name: String });
userSchema.plugin(tenantIdPlugin);
const User = mongoose.model('User', userSchema);

const tenant = createTenant({ resolver: 'subdomain', storage: mongooseStorage() });

const app = express();
app.use(tenant.middleware());
app.get('/users', async (req, res) => res.json(await User.find()));
app.listen(3000);
```

**What happened here?** One database holds both the tenant list and the users.

You can keep the list in MongoDB and the data in another database. Pass both: `createTenant({ storage, adapter })`.

### Common Mistakes

- Passing `mongooseStorage()` as `adapter`. It goes in `storage`.

### Advanced notes

`tenant.db()` needs an `adapter`. With only this storage, it throws. Use [tenant-mongodb](/docs/tenant-mongodb) for that.

## Connections

**Simple explanation:** The package never opens a connection. It uses yours. So you also close it.

| You have | Write |
|---|---|
| `mongoose.connect(...)` | `mongooseStorage()` |
| Another Mongoose connection | `mongooseStorage(connection)` |
| A `Db` from the driver | `createMongoStorage(db)` |
| A function that connects later | `createMongoStorage(async () => db)` |

```js
import mongoose from 'mongoose';
import { createTenant } from '@node-tenant/tenant-core';
import { mongooseStorage } from '@node-tenant/tenant-storage-mongodb';

// The tenant list lives in its own database, on its own connection
const control = mongoose.createConnection('mongodb://127.0.0.1:27017/tenant-control');
const tenant = createTenant({ storage: mongooseStorage(control) });

await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' });
console.log(control.name, (await tenant.listTenants()).length);
await control.close();
// Output: tenant-control 1
```

**What happened here?** The storage waited for the connection, then saved Acme there.

### Common Mistakes

- Expecting `tenant.close()` to close your connection. It closes adapters only.

### Advanced notes

Pool size is a setting of your own client, for example `maxPoolSize` in the connection string.

## Indexes and duplicate protection

**Simple explanation:** An index is a sorted list for fast search. A unique index also refuses doubles. The package creates them on first use.

| Collection | Index | Unique |
|---|---|---|
| `tenants` | `slug` | Yes |
| `tenant_organizations` | `slug` | Yes |
| `tenant_domains` | `domain` | Yes |
| `resource_shares` | `resourceType`, `resourceId`, `targetTenantId` | No |
| `audit_logs` | `tenantId`, `createdAt` | No |
| `tenants` | `id` (0.2.4+) | Yes |

```js
import './db.js';
import { tenant } from './tenant.js';

// Two requests send the same slug at once — only one tenant is created
const results = await Promise.allSettled([
  tenant.addTenant({ name: 'Wayne One', slug: 'wayne' }),
  tenant.addTenant({ name: 'Wayne Two', slug: 'wayne' }),
]);
console.log(results.filter((r) => r.status === 'fulfilled').length);
console.log(results.find((r) => r.status === 'rejected').reason.message);
// Output:
// 1
// [tenant-storage-mongodb] Tenant slug "wayne" already exists
```

**What happened here?** Both requests arrived together. MongoDB saved only one Wayne and rejected the other.

To manage indexes yourself:

```js
import { MongoClient } from 'mongodb';
import { createMongoStorage } from '@node-tenant/tenant-storage-mongodb';

const client = await new MongoClient('mongodb://127.0.0.1:27017').connect();
const storage = createMongoStorage(client.db('tenant-control'), { autoIndex: false });
await storage.ensureIndexes(); // run this once, in your deploy script

console.log((await client.db('tenant-control').collection('tenants').indexes()).map((index) => index.name));
await client.close();
// Output: [ '_id_', 'slug_1', 'id_1' ]
```

**What happened here?** The app does not create indexes at runtime. Your deploy script does.

### Common Mistakes

- Setting `autoIndex: false` and never calling `ensureIndexes()`. Then nothing stops two equal slugs at the same moment.

### Advanced notes

Until the unique slug or domain index exists (for example because old data has duplicates), reads work but new tenants, organizations and domains are refused. Node prints a warning. Fix the data, then call `ensureIndexes()` to see the exact error. The package tries again by itself. With 0.2.3 and older, the app kept creating tenants without that protection.

## Transactions and migrations

**Simple explanation:** A transaction means "all or nothing". This package does not use one. Each call saves on its own.

```js
import { tenant } from './tenant.js';

const created = await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' });
try {
  await tenant.runAsTenant(created.id, async () => {
    // create the first user, default settings, ...
  });
} catch (err) {
  await tenant.deleteTenant(created.id, { deleteData: true }); // undo by hand
  throw err;
}
```

**What happened here?** If the setup fails, we remove the new tenant again.

You need no migrations for the tenant list.

### Common Mistakes

- Expecting a Mongoose session to cover `addTenant()`. It takes no session.

### Advanced notes

Writing the tenant and writing its audit log are two steps. If the second one fails, the tenant exists and the call throws.

## Background jobs, queues and cache

**Simple explanation:** Workers need the same tenant list. Give them the same storage.

```js
import { tenant } from './tenant.js';

for (const one of await tenant.listTenants({ status: 'active' })) {
  await tenant.runAsTenant(one.id, async () => {
    console.log('nightly job for', one.slug);
  });
}
```

**What happened here?** The worker read the list and ran one job for each tenant.

See [tenant-core: jobs](../tenant-core/guides.md#background-jobs-and-queues) and [cache](../tenant-core/guides.md#cache).

### Common Mistakes

- Running this loop without the `status` filter. Paused tenants would be included.

### Advanced notes

`listTenants()` loads all matches into memory. It has no paging.
