# Guides


## Use it with other packages

**Simple explanation:** Use this adapter for the tenant list and databases. Add `tenant-mongoose` when you want models.

```js
import mongoose from 'mongoose';
import { createTenant } from '@node-tenant/tenant-core';
import { createMongoAdapter } from '@node-tenant/tenant-mongodb';
import { tenantIdPlugin } from '@node-tenant/tenant-mongoose';

const url = 'mongodb://localhost:27017/myapp';
await mongoose.connect(url);

// tenant-mongodb: the tenant list, tenant.db() and the strategies
const tenant = createTenant({ strategy: 'tenantId', resolver: 'subdomain', adapter: createMongoAdapter({ connection: url }) });

// tenant-mongoose: your Mongoose models
const userSchema = new mongoose.Schema({ name: String });
userSchema.plugin(tenantIdPlugin);
const User = mongoose.model('User', userSchema);

await tenant.ensureTenant({ name: 'Acme Corp', slug: 'acme' });
await tenant.runAsTenant('acme', async () => {
  await User.create({ name: 'Rahul' });               // a Mongoose model
  await tenant.db('notes').insert({ text: 'Hello' }); // the common data API
  console.log(await User.countDocuments(), await tenant.db('notes').count());
});
await tenant.close();
await mongoose.disconnect();
// Output: 1 1
```

**What happened here?** Both packages used the same database and the same current tenant.

For Express, add `app.use(tenant.middleware())`. See the [Quick Start](getting-started.md#quick-start). One database per tenant with Mongoose: [tenant-mongoose guides](../tenant-mongoose/guides.md#one-database-per-tenant).

### Common Mistakes

- Using the same collection in Mongoose and in `tenant.db()`. Their documents have a different shape.

### Advanced notes

The two packages open two separate clients. Count both for your connection limit.

## Native queries

**Simple explanation:** `tenant.db()` handles daily work. For ranges, joins or statistics, ask the adapter for the real MongoDB `Db`.

```js
import { createTenant } from '@node-tenant/tenant-core';
import { createMongoAdapter } from '@node-tenant/tenant-mongodb';

const adapter = createMongoAdapter({ connection: 'mongodb://localhost:27017/myapp' });
const tenant = createTenant({ adapter });
const acme = await tenant.ensureTenant({ name: 'Acme Corp', slug: 'acme' });

await tenant.runAsTenant('acme', async () => {
  await tenant.db('orders').insert({ total: 50 });
  await tenant.db('orders').insert({ total: 500 });
});

const db = await adapter.switchTo(acme);
const big = await db.collection('orders').countDocuments(adapter.scope({ total: { $gt: 100 } }, acme.id));
console.log(big);
await tenant.close();
// Output: 1
```

**What happened here?** `adapter.scope()` added `tenantId` to the filter. Without it, the query would count the orders of all tenants.

### Common Mistakes

- Forgetting `adapter.scope()` with the `tenantId` strategy. This is a data leak.
- Starting an aggregation without `{ $match: { tenantId } }` as the first stage.

### Advanced notes

- `scope()` protects the filter only. For inserts, set `tenantId` yourself.
- Documents from `tenant.db()` have a string `id` next to MongoDB's `_id`.

## Connections and pooling

**Simple explanation:** A pool is a group of open connections that are used again and again. This adapter has one client and one pool for all tenants.

```js
import { createTenant } from '@node-tenant/tenant-core';
import { createMongoAdapter } from '@node-tenant/tenant-mongodb';

const tenant = createTenant({
  strategy: 'database',
  adapter: createMongoAdapter({ connection: 'mongodb://localhost:27017/myapp?maxPoolSize=20' }),
});

process.once('SIGTERM', async () => {
  await tenant.close(); // give the connections back
  process.exit(0);
});
```

**What happened here?** The pool has at most 20 connections. More tenants do not need more pools, because one client can reach every database.

| Question | Answer |
|---|---|
| When does it connect? | On the first query |
| One connection per tenant? | No. One shared client. |
| How do I set the pool size? | `maxPoolSize` in the connection string |
| How do I close it? | `await tenant.close()` |

### Common Mistakes

- Calling `createMongoAdapter()` inside a route. Every request would open a new client. Call it once.
- Forgetting `tenant.close()` in scripts. The script does not end.

### Advanced notes

If the first connection fails, the call throws. The next call connects again, so you do not need to restart the process.

## Models and schemas

**Simple explanation:** MongoDB needs no table definition. `tenant.db()` checks names, not your fields.

```js
import { createTenant } from '@node-tenant/tenant-core';
import { createMongoAdapter } from '@node-tenant/tenant-mongodb';

const tenant = createTenant({ adapter: createMongoAdapter({ connection: 'mongodb://localhost:27017/myapp' }) });
await tenant.ensureTenant({ name: 'Acme Corp', slug: 'acme' });

function newUser({ name, email }) {
  if (!name || !email) throw new Error('name and email are required');
  return { name, email };
}

await tenant.runAsTenant('acme', async () => {
  const user = await tenant.db('users').insert(newUser({ name: 'Rahul', email: 'rahul@acme.com' }));
  console.log(Object.keys(user));
});
await tenant.close();
// Output: [ 'id', 'name', 'email' ]
```

**What happened here?** Our own function checked the fields. The adapter added `id`.

A value that must be unique **inside one tenant** needs a compound index: `{ tenantId: 1, email: 1 }`.

### Common Mistakes

- A unique index on `email` alone. Then two tenants cannot have the same person.
- Collection names such as `Users` or `user-notes`. Allowed: `a-z`, `0-9`, `_`.

### Advanced notes

- Names such as `tenants` and `audit_logs` are reserved.
- The adapter creates an index on `tenantId` when it first uses a collection.
- For validation and relations, use [tenant-mongoose](/docs/tenant-mongoose).

## Migrations

**Simple explanation:** A migration changes data or indexes that already exist. MongoDB has no built-in tool, so write a loop or use `migrate-mongo`.

```js
import { createTenant } from '@node-tenant/tenant-core';
import { createMongoAdapter } from '@node-tenant/tenant-mongodb';

const adapter = createMongoAdapter({ connection: 'mongodb://localhost:27017/myapp' });
const tenant = createTenant({ strategy: 'database', adapter });
await tenant.ensureTenant({ name: 'Acme Corp', slug: 'acme' });
await tenant.ensureTenant({ name: 'Globex Inc', slug: 'globex' });

for (const one of await tenant.listTenants()) {
  const db = await adapter.switchTo(one);
  await db.collection('users').createIndex({ email: 1 }, { unique: true });
  console.log('done:', db.databaseName);
}
await tenant.close();
// Output:
// done: tenant_acme
// done: tenant_globex
```

**What happened here?** Every tenant database got the new index. Running it twice is safe.

### Common Mistakes

- Forgetting new tenants. Run the same steps after `addTenant()`.
- Relying on `tenant.migrate()`. It prints a reminder and does nothing.

### Advanced notes

With the `tenantId` strategy there is one shared database. Run the change once.

## Transactions

**Simple explanation:** A transaction means "all or nothing". Either both changes are saved, or none.

`tenant.db()` has no transactions. Use your own client:

```js
import { MongoClient } from 'mongodb';

const client = new MongoClient('mongodb://localhost:27017/myapp?replicaSet=rs0');
const accounts = client.db().collection('accounts');
await accounts.insertMany([
  { tenantId: 't1', name: 'cash', amount: 100 },
  { tenantId: 't1', name: 'bank', amount: 0 },
]);

await client.withSession((session) =>
  session.withTransaction(async () => {
    await accounts.updateOne({ tenantId: 't1', name: 'cash' }, { $inc: { amount: -30 } }, { session });
    await accounts.updateOne({ tenantId: 't1', name: 'bank' }, { $inc: { amount: 30 } }, { session });
  }),
);
console.log((await accounts.findOne({ tenantId: 't1', name: 'bank' })).amount);
await client.close();
// Output: 30
```

**What happened here?** The money moved in one step. In your app, take the tenant id from `tenant.currentOrThrow().id`.

### Common Mistakes

- Forgetting `{ session }` on one call. That call is outside the transaction.
- Running it without a replica set. MongoDB answers with an error.

### Advanced notes

One transaction can touch several databases, so it also works with the `database` strategy.

## Background jobs, queues and cache

**Simple explanation:** A worker has no request. Tell it which tenant to use.

```js
import { createTenant, tenantCacheKey } from '@node-tenant/tenant-core';
import { createMongoAdapter } from '@node-tenant/tenant-mongodb';

const tenant = createTenant({ adapter: createMongoAdapter({ connection: 'mongodb://localhost:27017/myapp' }) });
const acme = await tenant.ensureTenant({ name: 'Acme Corp', slug: 'acme' });

const job = { tenantId: acme.id, name: 'Priya' }; // from your queue
await tenant.runAsTenant(job.tenantId, async () => {
  await tenant.db('users').insert({ name: job.name });
  console.log(tenantCacheKey('users') === `tenant:${acme.id}:users`);
});
await tenant.close();
// Output: true
```

**What happened here?** The job saved Priya for Acme. The cache key contains the tenant.

### Common Mistakes

- Using one cache key for all tenants.

### Advanced notes

More: [tenant-core: jobs](../tenant-core/guides.md#background-jobs-and-queues) and [cache](../tenant-core/guides.md#cache).

## Manual wiring

**Simple explanation:** The older function `createMongoDBDatabaseAdapter()` still works. Use it when you must create the `MongoClient` yourself.

```js
import { MongoClient } from 'mongodb';
import { createTenant } from '@node-tenant/tenant-core';
import { createMongoStorage } from '@node-tenant/tenant-storage-mongodb';
import { createMongoDBDatabaseAdapter } from '@node-tenant/tenant-mongodb';

const client = await new MongoClient('mongodb://127.0.0.1:27017').connect();
const databases = createMongoDBDatabaseAdapter({ client }); // a separate database per tenant

const tenant = createTenant({
  strategy: 'database',
  resolver: 'subdomain',
  storage: createMongoStorage(client.db('tenant-control')),
  database: databases,
});

const acme = await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' });
const db = await databases.switchTenant(acme);
console.log(db.databaseName);
await client.close();
// Output: tenant_acme
```

**What happened here?** Creating Acme prepared its own database. `switchTenant()` returned that database.

The tenant list has its own database, `tenant-control`. The hyphen matters: a tenant's database is `<dbPrefix><slug>`, and a slug can't contain one. **Already using `tenant_control`?** Keep the name (your tenant list is in it), update to `@node-tenant/tenant-mongodb` 0.2.4 or later, and check that no tenant has the slug `control`.

### Common Mistakes

- Expecting `tenant.db()` here. It needs `createMongoAdapter()`.

### Advanced notes

Here you close the client yourself. `tenant.close()` does nothing without an `adapter`. Install `tenant-storage-mongodb` for this setup.
