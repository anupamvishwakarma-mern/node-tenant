# API reference


## createMongoAdapter

**Simple explanation:** Creates the adapter for `createTenant({ adapter })`.

`createMongoAdapter({ connection, dbPrefix? })` → `TenantDBAdapter`

It throws without `connection`, and for an unsafe `dbPrefix`.

```js
import { createMongoAdapter } from '@node-tenant/tenant-mongodb';

const adapter = createMongoAdapter({ connection: 'mongodb://localhost:27017/myapp' });
console.log(adapter.scope({ active: true }, 't1'));
await adapter.close();
// Output: { active: true, tenantId: 't1' }
```

**What happened here?** `scope()` added the tenant to a native filter.

| Member | What it does |
|---|---|
| `storage` | The tenant list |
| `capabilities` | `{ tenantId: true, schema: false, database: true, migrations: 'external' }` |
| `scope(filter, tenantId)` | Adds `tenantId` to a filter. Throws if the filter has another `tenantId` |
| `switchTo(tenant)` | `Promise<Db>`: shared, or the tenant's own |
| `provision(tenant)` | Checks the connection to the tenant database |
| `deprovision(tenant)` | **Drops** the tenant database (`database` strategy) |
| `collection(name, getContext)` | Used by `tenant.db()` |
| `deleteTenantData(tenant)` | Deletes the tenant's documents (`tenantId` strategy), returns how many |
| `migrate()`, `migrateAll()` | Print a reminder once |
| `close()` | Closes the client |

### Common Mistakes

- Calling `deprovision()` to "disconnect". It deletes the database.

### Advanced notes

`tenant-core` calls most of these for you. You mainly need `scope()` and `switchTo()`.

## tenant.db on MongoDB

**Simple explanation:** The six functions are the same on every database. They are described in [tenant-core: Data API](../tenant-core/api.md#data-api).

```js
import { createTenant } from '@node-tenant/tenant-core';
import { createMongoAdapter } from '@node-tenant/tenant-mongodb';

const tenant = createTenant({ adapter: createMongoAdapter({ connection: 'mongodb://localhost:27017/myapp' }) });
await tenant.ensureTenant({ name: 'Acme Corp', slug: 'acme' });

await tenant.runAsTenant('acme', async () => {
  const notes = tenant.db('notes');
  await notes.insert({ text: 'B', done: false });
  await notes.insert({ text: 'A', done: true });
  console.log((await notes.find({}, { sort: { text: 1 } })).map((note) => note.text));
  console.log(await notes.update({ done: false }, { done: true }));
});
await tenant.close();
// Output:
// [ 'A', 'B' ]
// 1
```

### Common Mistakes

- Searching with `_id`. Use `id`, a string.
- Filter values are plain values (equality). Objects, lists and regular expressions are refused. `find()` takes `limit` and one `sort` field.

### Advanced notes

`_id` and `tenantId` are removed from the results.

## createMongoDBDatabaseAdapter

**Simple explanation:** The older function for one database per tenant.

`createMongoDBDatabaseAdapter({ client, dbPrefix = 'tenant_' })` → `MongoDBDatabaseAdapter`

| Method | What it does |
|---|---|
| `createTenantDatabase(tenant)` | Prepares `tenant_<slug>`. Runs when a `database` tenant is created. |
| `deleteTenantDatabase(tenant)` | Drops the database. Runs when the tenant is deleted. |
| `switchTenant(tenant)` | Returns the tenant's `Db`. |
| `seedTenant(tenant, seedFn)` | Calls `seedFn(db)` with the tenant's `Db`. |
| `migrateTenant()` / `migrateAll()` | Print a message, change nothing. Use a tool such as `migrate-mongo`. |

Full example: [Manual wiring](guides.md#manual-wiring).

```js
import { MongoClient } from 'mongodb';
import { createMongoDBDatabaseAdapter } from '@node-tenant/tenant-mongodb';

const databases = createMongoDBDatabaseAdapter({ client: new MongoClient('mongodb://127.0.0.1:27017') });
console.log(typeof databases.switchTenant);
// Output: function
```

### Common Mistakes

- Calling `seedTenant()` without a function. It throws.

### Advanced notes

The slug is checked (`^[a-z0-9_]+$`, max 50) before it becomes a database name. Types: `MongoAdapterOptions`, `MongoDBDatabaseAdapterOptions`, `MongoDBDatabaseAdapter`.
