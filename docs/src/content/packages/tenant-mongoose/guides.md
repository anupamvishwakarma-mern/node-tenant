# Guides


## Use it with other packages

**Simple explanation:** Core finds the tenant, storage keeps the list, this package filters the models.

| Package | Its job |
|---|---|
| [`tenant-core`](/docs/tenant-core) | Finds the tenant |
| [`tenant-storage-mongodb`](/docs/tenant-storage-mongodb) | Saves the list of tenants |
| `tenant-mongoose` | Filters your models |
| [`tenant-mongodb`](/docs/tenant-mongodb) | Optional: `tenant.db()` and one database per tenant |

A complete Express app is in the [Quick Start](getting-started.md#quick-start). Your models also work outside Express:

```js
import './db.js';
import { tenant } from './tenant.js';
import { User } from './models.js';

const names = await tenant.runAsTenant('acme', () => User.distinct('name'));
console.log(names);
// Output: [ 'Rahul' ]
```

**What happened here?** A script read Acme's users with the same model.

### Common Mistakes

- Creating a second `createTenant()` in a script. Import the one from `tenant.js`.

### Advanced notes

`tenant-mongodb` and Mongoose use two separate clients to MongoDB.

## Models and schemas

**Simple explanation:** Tenant data gets the plugin. Data for everybody does not.

```js
import mongoose from 'mongoose';
import { createTenant } from '@node-tenant/tenant-core';
import { tenantIdPlugin } from '@node-tenant/tenant-mongoose';
import { mongooseStorage } from '@node-tenant/tenant-storage-mongodb';

await mongoose.connect('mongodb://127.0.0.1:27017/my_tenant_app');

// Shared by all tenants: no plugin
const Country = mongoose.model('Country', new mongoose.Schema({ code: String }));

// Tenant data: with the plugin, and an email that is unique inside one tenant
const memberSchema = new mongoose.Schema({ email: String });
memberSchema.plugin(tenantIdPlugin);
memberSchema.index({ tenantId: 1, email: 1 }, { unique: true });
const Member = mongoose.model('Member', memberSchema);
await Member.init(); // wait for the index

const tenant = createTenant({ storage: mongooseStorage() });
await Country.create({ code: 'IN' });
for (const slug of ['acme', 'globex']) {
  await tenant.ensureTenant({ name: slug, slug });
  await tenant.runAsTenant(slug, () => Member.create({ email: 'rahul@mail.com' }));
}

await tenant.runAsTenant('acme', async () => {
  console.log(await Member.countDocuments(), await Country.countDocuments());
  try {
    await Member.create({ email: 'rahul@mail.com' });
  } catch (err) {
    console.log(err.code);
  }
});
await mongoose.disconnect();
// Output:
// 1 1
// 11000
```

**What happened here?** Both tenants have a Rahul. A second Rahul inside Acme was refused (`11000` = duplicate).

`populate()` is filtered when the other model has the plugin. A reference to another tenant's document gives `null`.

### Common Mistakes

- `email: { type: String, unique: true }`. It is unique over **all** tenants.
- Forgetting the plugin on a model that you `populate()`.

### Advanced notes

If your schema already has a `tenantId` field, the plugin uses it. It then adds no index and no `required`.

## Aggregations

**Simple explanation:** The plugin adds a filter at the start of each aggregation. Other collections inside it are your job.

```js
import mongoose from 'mongoose';
import { createTenant } from '@node-tenant/tenant-core';
import { tenantIdPlugin } from '@node-tenant/tenant-mongoose';
import { mongooseStorage } from '@node-tenant/tenant-storage-mongodb';

await mongoose.connect('mongodb://127.0.0.1:27017/my_tenant_app');
const customerSchema = new mongoose.Schema({ code: String, name: String });
const orderSchema = new mongoose.Schema({ customer: String, total: Number });
customerSchema.plugin(tenantIdPlugin);
orderSchema.plugin(tenantIdPlugin);
const Customer = mongoose.model('Customer', customerSchema);
const Order = mongoose.model('Order', orderSchema);

const tenant = createTenant({ storage: mongooseStorage() });
for (const slug of ['acme', 'globex']) {
  await tenant.ensureTenant({ name: slug, slug });
  await tenant.runAsTenant(slug, async () => {
    await Customer.create({ code: 'c1', name: `Customer of ${slug}` });
    await Order.create({ customer: 'c1', total: 100 });
  });
}

const rows = await tenant.runAsTenant('acme', () =>
  Order.aggregate([
    {
      $lookup: {
        from: 'customers',
        localField: 'customer',
        foreignField: 'code',
        pipeline: [{ $match: { tenantId: tenant.currentOrThrow().id } }], // you must add this
        as: 'found',
      },
    },
    { $project: { _id: 0, total: 1, names: '$found.name' } },
  ]),
);
console.log(rows);
await mongoose.disconnect();
// Output: [ { total: 100, names: [ 'Customer of acme' ] } ]
```

**What happened here?** The plugin filtered `orders`. Our own `$match` filtered `customers`. Without it, the customer of Globex would be in the list.

### Common Mistakes

- `$lookup`, `$unionWith` or `$graphLookup` without a tenant filter.

### Advanced notes

`$geoNear` must be the first stage, but the plugin puts `$match` first, so MongoDB answers with an error. Use a `$near` or `$geoWithin` filter in `find()` instead.

## Bulk writes

**Simple explanation:** `bulkWrite()` sends many changes at once. It is filtered too.

```js
import './db.js';
import { tenant } from './tenant.js';
import { User } from './models.js';

// Globex changes every user's email — bulkWrite also stays inside Globex
await tenant.runAsTenant('globex', async () => {
  await User.bulkWrite([{ updateMany: { filter: {}, update: { $set: { email: 'team@globex.com' } } } }]);
});

const rahul = await tenant.runAsTenant('acme', async () => await User.findOne({ name: 'Rahul' }).lean());
console.log(rahul.email);
// Output: rahul@acme.com
```

**What happened here?** Globex updated "all" users. Only Globex's users changed. Rahul in Acme kept his email.

### Common Mistakes

- Using `User.collection.bulkWrite()`. That one is not filtered.

### Advanced notes

An operation the plugin does not know throws. It never passes unfiltered.

## Transactions

**Simple explanation:** A transaction means "all or nothing". Use Mongoose as you always do. The plugin works inside.

```js
import mongoose from 'mongoose';
import { createTenant } from '@node-tenant/tenant-core';
import { tenantIdPlugin } from '@node-tenant/tenant-mongoose';
import { mongooseStorage } from '@node-tenant/tenant-storage-mongodb';

await mongoose.connect('mongodb://127.0.0.1:27017/my_tenant_app?replicaSet=rs0');
const accountSchema = new mongoose.Schema({ name: String, amount: Number });
accountSchema.plugin(tenantIdPlugin);
const Account = mongoose.model('Account', accountSchema);

const tenant = createTenant({ storage: mongooseStorage() });
await tenant.ensureTenant({ name: 'Acme Corp', slug: 'acme' });

await tenant.runAsTenant('acme', async () => {
  await Account.create([{ name: 'cash', amount: 100 }, { name: 'bank', amount: 0 }]);
  try {
    await mongoose.connection.transaction(async (session) => {
      await Account.updateOne({ name: 'cash' }, { $inc: { amount: -30 } }, { session });
      throw new Error('power cut');
    });
  } catch (err) {
    console.log(err.message);
  }
  console.log((await Account.findOne({ name: 'cash' })).amount);
});
await mongoose.disconnect();
// Output:
// power cut
// 100
```

**What happened here?** The change was undone, because the transaction did not finish.

### Common Mistakes

- Forgetting `{ session }`. That call is outside the transaction.
- No replica set. Transactions need one.

### Advanced notes

With `useTenantModel`, start the transaction on the tenant's connection: `useTenantConnection(getConnection).transaction(...)`.

## Migrations

**Simple explanation:** A migration changes data that already exists. The package has no migration tool. Loop over your tenants.

```js
import mongoose from 'mongoose';
import { createTenant } from '@node-tenant/tenant-core';
import { tenantIdPlugin } from '@node-tenant/tenant-mongoose';
import { mongooseStorage } from '@node-tenant/tenant-storage-mongodb';

await mongoose.connect('mongodb://127.0.0.1:27017/my_tenant_app');
const taskSchema = new mongoose.Schema({ title: String, status: String });
taskSchema.plugin(tenantIdPlugin);
const Task = mongoose.model('Task', taskSchema);

const tenant = createTenant({ storage: mongooseStorage() });
await tenant.ensureTenant({ name: 'Acme Corp', slug: 'acme' });
await tenant.runAsTenant('acme', () => Task.create({ title: 'old task' }));

for (const one of await tenant.listTenants()) {
  const result = await tenant.runAsTenant(one.id, () =>
    Task.updateMany({ status: { $exists: false } }, { status: 'open' }),
  );
  console.log(one.slug, result.modifiedCount);
}
await mongoose.disconnect();
// Output: acme 1
```

**What happened here?** Old tasks got a status. A second run changes nothing.

Adding the plugin to an app with old data? Those documents have no `tenantId`, so nobody sees them. Give them an owner first. See the [FAQ](troubleshooting.md#faq).

### Common Mistakes

- Running the loop without the filter. Then it overwrites newer values.

### Advanced notes

`tenant.migrate()` needs an adapter. For MongoDB it only prints a reminder.

## One database per tenant

**Simple explanation:** Each tenant gets its own room. Every request opens the right one.

```js
import mongoose from 'mongoose';
import { createConnectionPool, useTenantModel } from '@node-tenant/tenant-mongoose';

// A separate database per tenant: tenant_acme, tenant_globex, ...
const getConnection = createConnectionPool('mongodb://127.0.0.1:27017');
const userSchema = new mongoose.Schema({ name: String });

app.get('/users', async (req, res) => {
  const User = useTenantModel('User', userSchema, getConnection); // this tenant's own database
  res.json(await User.find({}, { _id: 0, name: 1 }));
});
// curl http://acme.localhost:3000/users
// Output: [{"name":"Rahul"}]   (read from database tenant_acme)
```

**What happened here?** Each request used its own tenant's database. The slug is checked before it becomes a database name.

Add `tenant-mongodb` to create and drop those databases:

```js
import mongoose from 'mongoose';
import { createTenant } from '@node-tenant/tenant-core';
import { createMongoAdapter } from '@node-tenant/tenant-mongodb';
import { createConnectionPool, useTenantModel } from '@node-tenant/tenant-mongoose';

const url = 'mongodb://localhost:27017/myapp';
const prefix = 'myapp_'; // use the SAME prefix in both packages

// tenant-mongodb creates and drops one database per tenant: myapp_<slug>
const tenant = createTenant({
  strategy: 'database',
  resolver: 'subdomain',
  adapter: createMongoAdapter({ connection: url, dbPrefix: prefix }),
});
// tenant-mongoose opens a Mongoose connection to that same database
const getConnection = createConnectionPool(url, prefix);
const userSchema = new mongoose.Schema({ name: String });

await tenant.ensureTenant({ name: 'Globex Inc', slug: 'globex' });
await tenant.runAsTenant('globex', async () => {
  const User = useTenantModel('User', userSchema, getConnection);
  await User.create({ name: 'Priya' });
  console.log(User.db.name, await User.countDocuments());
});

await getConnection('globex').close();
await tenant.deleteTenant('globex', { deleteData: true }); // clean up the demo: this also drops myapp_globex
await tenant.close();
// Output: myapp_globex 1
```

**What happened here?** Priya was saved in Globex's own database. Deleting the tenant dropped that database.

### Common Mistakes

- Calling `useTenantModel()` once at the top of a file. Call it inside the request.
- Different prefixes in the two packages. They would use different databases.
- `populate()` between a tenant model and a model on another connection.

### Advanced notes

`useTenantModel()` keeps the first schema it gets for a name. Do not build a new schema per request.

## Connection cleanup

**Simple explanation:** Open connections use memory. Close them when your app stops.

```js
import mongoose from 'mongoose';
import { createConnectionPool } from '@node-tenant/tenant-mongoose';

const getConnection = createConnectionPool('mongodb://127.0.0.1:27017', 'tenant_', { maxPoolSize: 5 });
const acme = await getConnection('acme').asPromise();
console.log(acme.name, acme.readyState);

await mongoose.disconnect(); // closes every connection, also the tenant ones
console.log(acme.readyState);
// Output:
// tenant_acme 1
// 0
```

**What happened here?** `mongoose.disconnect()` closed the connection of Acme too (`1` = open, `0` = closed).

### Common Mistakes

- Many tenants with the default pool size. Each tenant has its own pool. Set `maxPoolSize`.

### Advanced notes

The pool keeps each connection until the process ends. There is no limit and no automatic close for unused tenants.

## Background jobs, queues and cache

**Simple explanation:** A worker has no request. Send the tenant id with the job.

```js
import './db.js';
import { tenant } from './tenant.js';
import { User } from './models.js';

const acme = await tenant.getTenant('acme');
const job = { tenantId: acme.id }; // what you put in the queue

await tenant.runAsTenant(job.tenantId, async () => {
  console.log('users:', await User.countDocuments());
});
// Output: users: 1
```

**What happened here?** The worker counted only Acme's users.

More: [tenant-core: jobs](../tenant-core/guides.md#background-jobs-and-queues) and [cache](../tenant-core/guides.md#cache).

### Common Mistakes

- Making the model `strict: false` to silence the error in a worker. Use `runAsTenant()`.

### Advanced notes

Workers must import your models, or `deleteTenant({ deleteData: true })` in a worker cleans nothing.
