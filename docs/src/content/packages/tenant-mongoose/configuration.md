# Configuration


## tenantIdPlugin options

**Simple explanation:** The defaults are the safe choice. Change them for special models only.

| Name | Type | Default | Description |
|---|---|---|---|
| `field` | `string` | `'tenantId'` | Name of the field with the tenant id. |
| `strict` | `boolean` | `true` | `false` = queries also run without a tenant, and see **all** tenants. |
| `index` | `boolean` | `true` | Adds an index on the field. |
| `deleteWithTenant` | `boolean` | `true` | `deleteTenant(..., { deleteData: true })` also deletes this model's data. |

```js
import mongoose from 'mongoose';
import { tenantIdPlugin } from '@node-tenant/tenant-mongoose';

const auditSchema = new mongoose.Schema({ action: String });
auditSchema.plugin(tenantIdPlugin, {
  field: 'tenantId', // field name (default 'tenantId')
  strict: true,      // false = queries also run without a tenant (only for admin models)
  index: true,       // adds an index on tenantId (default true)
  deleteWithTenant: true, // deleteTenant(..., { deleteData: true }) also deletes this model's data
});
console.log(Object.keys(auditSchema.paths));
// Output: [ 'action', '_id', 'tenantId' ]
```

**What happened here?** The plugin added a `tenantId` field to the schema.

`deleteWithTenant: false` keeps a model's data when its tenant is deleted with `{ deleteData: true }` (useful for invoices).

### Common Mistakes

- `strict: false` on normal models. A forgotten tenant then returns everyone's data.

### Advanced notes

With `strict: false`, queries **inside** a tenant are still filtered.

## createConnectionPool parameters

**Simple explanation:** For one database per tenant only.

| Name | Type | Default | Description |
|---|---|---|---|
| `baseUri` | `string` | — | Required. Connection string of the server. |
| `dbPrefix` | `string` | `'tenant_'` | Start of each database name. |
| `connectOptions` | Mongoose `ConnectOptions` | `{}` | For example `{ maxPoolSize: 5 }`. |

```js
import { createConnectionPool } from '@node-tenant/tenant-mongoose';

const getConnection = createConnectionPool(process.env.MONGO_URI, 'myapp_', { maxPoolSize: 5 });
```

### Common Mistakes

- Setting `dbName` in `connectOptions`. The pool replaces it.

### Advanced notes

`dbPrefix` is not checked. Never build it from user input.

### Deleting and many tenants (0.3.3+)

- `deleteTenant(id, { deleteData: true })` drops the database of a `database` tenant made by the pool.
- The fourth parameter limits the pool: `createConnectionPool(uri, 'myapp_', {}, { maxConnections: 50 })`. The connection used longest ago is closed, so ask the pool again instead of keeping a model. Idle sockets close after 60 seconds (`maxIdleTimeMS`).
- `tenantIdPlugin` data is only deleted for models that are imported in the process that deletes. A closed connection now fails the delete, so you can retry.

## Environment variables

**Simple explanation:** The package reads none. Your `db.js` reads them.

| Name | Type | Default | Description |
|---|---|---|---|
| `MONGO_URI` | `string` | — | Example name from the quick start, for `mongoose.connect()` |

```bash
MONGO_URI="mongodb://127.0.0.1:27017/my_tenant_app" node server.js
```

### Common Mistakes

- No database name in the URI. Mongoose then uses `test`.

### Advanced notes

Keep the connection string out of git.
