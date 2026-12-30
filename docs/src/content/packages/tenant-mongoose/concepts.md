# Concepts


The big ideas live in [tenant-core: Concepts](../tenant-core/concepts.md). This page shows what they mean in Mongoose.

## Tenancy model and isolation

**Simple explanation:** With `tenantIdPlugin`, all tenants share one room and every paper has a name tag. With `useTenantModel`, each tenant has its own room.

| | `tenantIdPlugin` | `useTenantModel` |
|---|---|---|
| Database | One for all | One per tenant: `tenant_acme` |
| Connections | One | One per tenant |
| Backup of one tenant | Hard | One database |
| Good for | Most apps | Few, large tenants |

Use the model as tenant `globex` (Acme already has a user called Rahul):

```js
import './db.js';
import { tenant } from './tenant.js';
import { User } from './models.js';

await tenant.runAsTenant('globex', async () => {
  await User.create({ name: 'Priya', email: 'priya@globex.com' });
  console.log(await User.find({}, { _id: 0, name: 1 }).lean()); // Acme's Rahul is not shown
});
// Output: [ { name: 'Priya' } ]
```

**What happened here?** The plugin saved Globex's id on Priya. Then `find()` returned only Globex's users, not Rahul.

What the plugin does:

| Operation | What happens |
|---|---|
| `create()`, `save()`, `insertMany()` (also with `lean: true`) | Sets `tenantId` to the current tenant. |
| `bulkWrite()` | Filters every update / replace / delete by tenant. Stamps inserts. Changing `tenantId` throws. |
| `find`, `findOne`, `countDocuments`, `distinct` | Adds `{ tenantId }` to the filter. |
| `updateOne`, `updateMany`, `findOneAndUpdate`, `replaceOne` | Filters by tenant. Changing `tenantId` throws. |
| `deleteOne`, `deleteMany`, `findOneAndDelete` | Filters by tenant. |
| `aggregate()` | Adds `{ $match: { tenantId } }` as the first stage. |
| `estimatedDocumentCount()` | Throws. Use `countDocuments()`. |
| A filter with another tenant's id, such as `deleteMany({ tenantId: otherId })` | Throws. Nothing is read, changed or deleted. |
| Any query **without** a tenant | Throws. |

**Not filtered:** raw `Model.collection.*` calls (they skip Mongoose), `$lookup`, `$graphLookup` and `$unionWith` into other collections, `watch()`, `populate()` of a model without the plugin, and any query run with the option `middleware: false` (Mongoose 9).

With a database per tenant (`createConnectionPool`): `deleteData: true` does not drop the tenant's database, and the slug can't be changed. Drop the database before you give the slug to another tenant.

### Common Mistakes

- Using `Model.collection.find()` because it is faster. It returns every tenant's data.
- Using `save({ validateBeforeSave: false })` with a version older than 0.3.0. It sets `tenantId` only from 0.3.0.

### Advanced notes

- `findById()` and `exists()` are filtered too. Mongoose runs them as `findOne()`.
- `Model.watch()` (change streams) is not filtered.
- There is no `schema` strategy. MongoDB has no schemas.

## Tenant identification

**Simple explanation:** This package does not find the tenant. It asks `tenant-core`: "who is it now?"

```js
import mongoose from 'mongoose';
import { createTenant } from '@node-tenant/tenant-core';
import { mongooseStorage } from '@node-tenant/tenant-storage-mongodb';

await mongoose.connect('mongodb://127.0.0.1:27017/my_tenant_app');
const tenant = createTenant({ resolver: 'subdomain', storage: mongooseStorage() });
const acme = await tenant.ensureTenant({ name: 'Acme Corp', slug: 'acme' });

const found = await tenant.resolver({ hostname: 'acme.localhost' });
console.log(found.tenantId === acme.id);
await mongoose.disconnect();
// Output: true
```

**What happened here?** The resolver turned an address into a tenant id. The plugin uses that id.

All resolvers: [tenant-core: Tenant identification](../tenant-core/concepts.md#tenant-identification).

### Common Mistakes

- Using Mongoose in a middleware **above** `tenant.middleware()`. There is no tenant yet, so the query throws.

### Advanced notes

Login needs a user before the tenant is known? Keep users who work in many tenants in a model without the plugin.

## Tenant lifecycle

**Simple explanation:** You create a tenant, use it, pause it, delete it. The plugin helps with the last step.

```js
import mongoose from 'mongoose';
import { createTenant } from '@node-tenant/tenant-core';
import { tenantIdPlugin } from '@node-tenant/tenant-mongoose';
import { mongooseStorage } from '@node-tenant/tenant-storage-mongodb';

await mongoose.connect('mongodb://127.0.0.1:27017/my_tenant_app');
const orderSchema = new mongoose.Schema({ total: Number });
orderSchema.plugin(tenantIdPlugin);
const Order = mongoose.model('Order', orderSchema);

const tenant = createTenant({ storage: mongooseStorage() });
await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' });
await tenant.runAsTenant('acme', () => Order.create([{ total: 10 }, { total: 20 }]));

const result = await tenant.deleteTenant('acme', { deleteData: true });
console.log(result.deletedDocuments);
await mongoose.disconnect();
// Output: 2
```

**What happened here?** Both orders were deleted, then the tenant.

| Step | What you do |
|---|---|
| Create | `tenant.addTenant()`. The plugin needs no setup per tenant. |
| Update, pause | `tenant.manager.updateTenant()`. See [tenant-core](../tenant-core/concepts.md#tenant-lifecycle). |
| Change existing data | See [Migrations](guides.md#migrations) |
| Delete | `tenant.deleteTenant(id, { deleteData: true })` |

### Common Mistakes

- Deleting tenants in a script that does not import your models. Only loaded models are cleaned.
- Leaving out `deleteData: true`. The documents then stay without an owner.

### Advanced notes

- `deleteWithTenant: false` keeps a model's data. See [Configuration](configuration.md#tenantidplugin-options).
- With one database per tenant, use `tenant-mongodb` to [drop the database](guides.md#one-database-per-tenant).

## The current tenant (context)

**Simple explanation:** The plugin reads the tenant when the query **runs**. No tenant means an error, not all data.

```js
import { User } from './models.js';

try {
  await User.find(); // outside a request — no tenant
} catch (err) {
  console.log(err.message.slice(0, 50));
}
// Output: [tenant-mongoose] find() ran without a tenant cont
```

**What happened here?** The plugin refused to return everyone's data. In scripts, use `tenant.runAsTenant()`.

### Common Mistakes

- Returning a query from `runAsTenant()` inside an object, such as `{ users: User.find() }`. It runs later, without a tenant. Use `await`.

### Advanced notes

`runAsTenant('acme', () => User.find())` is fine. The query is awaited inside the tenant.
