# API reference


## tenantIdPlugin

**Simple explanation:** A Mongoose plugin. It ties a model to the current tenant.

`schema.plugin(tenantIdPlugin, options?)` → nothing

Options: [Configuration](configuration.md#tenantidplugin-options).

| Error | When |
|---|---|
| `<operation> ran without a tenant context` | No current tenant and `strict: true` |
| `Refusing to write tenantId=...` | You set another tenant's id |
| `Refusing an update pipeline that touches tenantId` | An update pipeline mentions the field |
| `Refusing to $rename a field to tenantId` | The value of another field would become the tenant id |
| `Refusing $replaceRoot in an update pipeline` | It replaces the whole document, with its tenant id |
| `estimatedDocumentCount() is not tenant-scoped` | Use `countDocuments()` |
| `bulkWrite operation "..." is not supported` | An unknown operation |

```js
import './db.js';
import { tenant } from './tenant.js';
import { User } from './models.js';

await tenant.runAsTenant('acme', async () => {
  try {
    await User.updateMany({}, { tenantId: 'someone-else' });
  } catch (err) {
    console.log(err.message.slice(0, 59));
  }
});
// Output: [tenant-mongoose] Refusing to write tenantId=someone-else w
```

**What happened here?** The plugin stopped a move to another tenant.

### Common Mistakes

- Looking for `tenantMongoosePlugin`. It does not exist. Old docs showed it by mistake.

### Advanced notes

The type of the options is `TenantIdPluginOptions`.

## getTenantIdPluginModels

**Simple explanation:** Lists the models that are cleaned when a tenant is deleted.

`getTenantIdPluginModels()` → array of models

```js
import mongoose from 'mongoose';
import { getTenantIdPluginModels, tenantIdPlugin } from '@node-tenant/tenant-mongoose';

const invoiceSchema = new mongoose.Schema({ total: Number });
invoiceSchema.plugin(tenantIdPlugin, { deleteWithTenant: false });
mongoose.model('Invoice', invoiceSchema);

const orderSchema = new mongoose.Schema({ total: Number });
orderSchema.plugin(tenantIdPlugin);
mongoose.model('Order', orderSchema);

console.log(getTenantIdPluginModels().length);
// Output: 1
```

**What happened here?** Orders are deleted with the tenant. Invoices are kept.

### Common Mistakes

- Calling it before your models are loaded.

### Advanced notes

Use it in a test to check that every tenant model is in the list.

## createConnectionPool

**Simple explanation:** Makes a function that opens one connection per tenant and keeps it.

`createConnectionPool(baseUri, dbPrefix?, connectOptions?)` → `(slug) => Connection`

The function throws `InvalidTenantSlugError` for an unsafe slug.

```js
import { createConnectionPool } from '@node-tenant/tenant-mongoose';

const getConnection = createConnectionPool('mongodb://127.0.0.1:27017');
try {
  getConnection('../admin');
} catch (err) {
  console.log(err.name);
}
// Output: InvalidTenantSlugError
```

**What happened here?** The bad name never reached MongoDB.

### Common Mistakes

- Passing a tenant id. It needs the slug.

### Advanced notes

The connection is returned at once and connects in the background. Its type is `ConnectionFactory`.

## useTenantConnection

**Simple explanation:** Gives you the connection of the current tenant.

`useTenantConnection(getConnection)` → `Connection`. It throws without a tenant.

```js
import { createConnectionPool, useTenantConnection } from '@node-tenant/tenant-mongoose';

const getConnection = createConnectionPool('mongodb://127.0.0.1:27017');

app.get('/stats', async (req, res) => {
  const connection = useTenantConnection(getConnection);
  res.json({ database: connection.name });
});
```

**What happened here?** Acme gets `tenant_acme`.

### Common Mistakes

- Closing this connection at the end of a request. Other requests use it too.

### Advanced notes

Use it for transactions on a tenant database.

## useTenantModel

**Simple explanation:** Gives you a model on the database of the current tenant.

`useTenantModel(name, schema, getConnection)` → `Model`. It throws without a tenant.

| Parameter | Type |
|---|---|
| `name` | `string` |
| `schema` | Mongoose `Schema` |
| `getConnection` | Result of `createConnectionPool()` |

Example: [One database per tenant](guides.md#one-database-per-tenant).

```js
import mongoose from 'mongoose';
import { createConnectionPool, useTenantModel } from '@node-tenant/tenant-mongoose';

try {
  useTenantModel('User', new mongoose.Schema({}), createConnectionPool('mongodb://127.0.0.1:27017'));
} catch (err) {
  console.log(err.message.slice(0, 39));
}
// Output: [tenant-core] No tenant context active.
```

### Common Mistakes

- Adding `tenantIdPlugin` and expecting one shared database. Pick one of the two ways.

### Advanced notes

The model is created once per tenant and reused.
