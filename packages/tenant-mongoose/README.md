# @node-tenant/tenant-mongoose

> Mongoose support for `@node-tenant/tenant`. It filters your Mongoose queries by tenant.

[![npm version](https://img.shields.io/npm/v/@node-tenant/tenant-mongoose)](https://www.npmjs.com/package/@node-tenant/tenant-mongoose)

```bash
npm install @node-tenant/tenant-core @node-tenant/tenant-mongoose mongoose
```

Tested with Mongoose 8 and 9. There are two ways to keep tenants apart:

| Export | Strategy | What it does |
|---|---|---|
| `tenantIdPlugin` | `tenantId` | One shared database. Every document gets a `tenantId`. **Start here.** |
| `useTenantModel`, `useTenantConnection`, `createConnectionPool` | `database` | Every tenant gets its own database, `tenant_<slug>`. |

> There is **no** `tenantMongoosePlugin` export. Old docs showed `mongoose.plugin(tenantMongoosePlugin)` by mistake. Use `tenantIdPlugin` on each schema.

## `tenantIdPlugin` — one shared database

```js
// models.js — User model; tenantIdPlugin har user ko uske tenant se jod deta hai
import mongoose from 'mongoose';
import { tenantIdPlugin } from '@node-tenant/tenant-mongoose';

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true },
});
userSchema.plugin(tenantIdPlugin); // har query apne aap sirf current tenant ka data dekhegi

export const User = mongoose.model('User', userSchema);
```

Use it as tenant `globex` (after the quick start, Acme already has a user called Rahul):

```js
import './db.js';
import { tenant } from './tenant.js';
import { User } from './models.js';

await tenant.runAsTenant('globex', async () => {
  await User.create({ name: 'Priya', email: 'priya@globex.com' });
  console.log(await User.find({}, { _id: 0, name: 1 }).lean()); // Acme ka Rahul nahi dikhega
});
// Output: [ { name: 'Priya' } ]
```

**Yahan kya hua?** The plugin saved Globex's id on Priya. Then `find()` returned only Globex's users, not Rahul.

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
| Any query **without** a tenant | Throws. |

Outside a request there is no tenant, so queries fail on purpose:

```js
import { User } from './models.js';

try {
  await User.find(); // request ke bahar — koi tenant nahi
} catch (err) {
  console.log(err.message.slice(0, 50));
}
// Output: [tenant-mongoose] find() ran without a tenant cont
```

**Yahan kya hua?** The plugin refused to return everyone's data. In scripts, use `tenant.runAsTenant()`.

Options:

```js
import mongoose from 'mongoose';
import { tenantIdPlugin } from '@node-tenant/tenant-mongoose';

const auditSchema = new mongoose.Schema({ action: String });
auditSchema.plugin(tenantIdPlugin, {
  field: 'tenantId', // field ka naam (default 'tenantId')
  strict: true,      // false = tenant ke bina bhi query chalegi (sirf admin models ke liye)
  index: true,       // tenantId par index (default true)
  deleteWithTenant: true, // deleteTenant(..., { deleteData: true }) par is model ka data bhi hatega
});
console.log(Object.keys(auditSchema.paths));
// Output: [ 'action', '_id', 'tenantId' ]
```

**Yahan kya hua?** The plugin added a `tenantId` field to the schema.

`deleteWithTenant: false` keeps a model's data when its tenant is deleted with `{ deleteData: true }` (useful for invoices).

`bulkWrite()` is filtered too:

```js
import './db.js';
import { tenant } from './tenant.js';
import { User } from './models.js';

// Globex sabhi users ka email badalta hai — bulkWrite bhi sirf Globex tak simit hai
await tenant.runAsTenant('globex', async () => {
  await User.bulkWrite([{ updateMany: { filter: {}, update: { $set: { email: 'team@globex.com' } } } }]);
});

const rahul = await tenant.runAsTenant('acme', async () => await User.findOne({ name: 'Rahul' }).lean());
console.log(rahul.email);
// Output: rahul@acme.com
```

**Yahan kya hua?** Globex updated "all" users. Only Globex's users changed. Rahul in Acme kept his email.

**Not filtered:** raw `Model.collection.*` calls (they skip Mongoose) and `$lookup` into other collections.

## `useTenantModel` — one database per tenant

```js
import mongoose from 'mongoose';
import { createConnectionPool, useTenantModel } from '@node-tenant/tenant-mongoose';

// Har tenant ka alag database: tenant_acme, tenant_globex, ...
const getConnection = createConnectionPool('mongodb://127.0.0.1:27017');
const userSchema = new mongoose.Schema({ name: String });

app.get('/users', async (req, res) => {
  const User = useTenantModel('User', userSchema, getConnection); // isi tenant ka DB
  res.json(await User.find({}, { _id: 0, name: 1 }));
});
// curl http://acme.localhost:3000/users
// Output: [{"name":"Rahul"}]   (read from database tenant_acme)
```

**Yahan kya hua?** Each request used its own tenant's database. The slug is checked before it becomes a database name.

| Export | What it does |
|---|---|
| `createConnectionPool(baseUri, dbPrefix = 'tenant_', connectOptions)` | One cached connection per tenant. |
| `useTenantConnection(getConnection)` | The connection of the current tenant. |
| `useTenantModel(name, schema, getConnection)` | A model on the current tenant's database. |

## License

MIT
