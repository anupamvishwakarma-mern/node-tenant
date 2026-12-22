# Concepts


The big ideas live in [tenant-core: Concepts](../tenant-core/concepts.md). This page shows what they mean in MongoDB.

## Tenancy model and isolation

**Simple explanation:** With `tenantId`, all tenants share one room and every item has a name tag. With `database`, every tenant has its own house.

| Strategy | Where the data is | Example |
|---|---|---|
| `tenantId` | The database in your connection string | `myapp.users` with a `tenantId` field |
| `database` | One database per tenant | `tenant_acme.users` |
| `schema` | Not supported | MongoDB has no schemas |

```js
import { createMongoAdapter } from '@node-tenant/tenant-mongodb';

const adapter = createMongoAdapter({ connection: 'mongodb://localhost:27017/myapp' });
console.log(adapter.displayName, adapter.capabilities);
await adapter.close();
// Output:
// MongoDB {
//   tenantId: true,
//   schema: false,
//   database: true,
//   migrations: 'external'
// }
```

**What happened here?** MongoDB has no schemas. Migrations use an external tool such as `migrate-mongo` (`tenant.migrate()` only prints a reminder).

One database per tenant:

```js
import { createTenant } from '@node-tenant/tenant-core';
import { createMongoAdapter } from '@node-tenant/tenant-mongodb';

const adapter = createMongoAdapter({ connection: 'mongodb://localhost:27017/myapp' });
const tenant = createTenant({ strategy: 'database', adapter });
const acme = await tenant.ensureTenant({ name: 'Acme Corp', slug: 'acme' });

await tenant.runAsTenant('acme', () => tenant.db('users').insert({ name: 'Rahul' }));

const db = await adapter.switchTo(acme);
console.log(db.databaseName, await db.collection('users').countDocuments());
await tenant.close();
// Output: tenant_acme 1
```

**What happened here?** Rahul was saved in Acme's own database. The code for `tenant.db()` did not change.

### Common Mistakes

- Using `strategy: 'schema'`. `createTenant()` throws at startup.
- Changing `dbPrefix` later. The app then looks in new, empty databases.

### Advanced notes

- The tenant list always stays in the main database, for both strategies.
- With the `database` strategy, documents still get a `tenantId`.

## Tenant identification

**Simple explanation:** The adapter keeps the tenant list. The resolver uses it to find the tenant of a request.

```js
import { createTenant } from '@node-tenant/tenant-core';
import { createMongoAdapter } from '@node-tenant/tenant-mongodb';

const tenant = createTenant({
  resolver: 'header', // 'subdomain' | 'domain' | 'path' | 'header' | your own function
  adapter: createMongoAdapter({ connection: 'mongodb://localhost:27017/myapp' }),
});
const acme = await tenant.ensureTenant({ name: 'Acme Corp', slug: 'acme' });

const found = await tenant.resolver({ headers: { 'x-tenant-id': 'acme' } });
console.log(found.tenantId === acme.id);
await tenant.close();
// Output: true
```

**What happened here?** The resolver looked for `acme` in the `tenants` collection.

All resolvers, JWT and custom domains: [tenant-core: Tenant identification](../tenant-core/concepts.md#tenant-identification).

### Common Mistakes

- Trusting the header for public traffic. Any client can send it.

### Advanced notes

There is no index on `tenants.id`. [Add one](../tenant-storage-mongodb/production.md#performance-and-limits) when you have many tenants.

## Tenant lifecycle

**Simple explanation:** Creating a tenant prepares its place. Deleting a tenant can remove that place.

| Action | `tenantId` | `database` |
|---|---|---|
| `addTenant()` | Saves the record | Saves the record. MongoDB creates the database on the first write. |
| `deleteTenant(id)` | Removes the record only | Removes the record and **drops the database** |
| `deleteTenant(id, { deleteData: true })` | Also deletes the tenant's documents | Same as above |

> **Warning:** with the `database` strategy, `deleteTenant()` drops all data of the tenant, even without `deleteData`. Make a backup first.

```js
import { createTenant } from '@node-tenant/tenant-core';
import { createMongoAdapter } from '@node-tenant/tenant-mongodb';

const tenant = createTenant({ adapter: createMongoAdapter({ connection: 'mongodb://localhost:27017/myapp' }) });
await tenant.ensureTenant({ name: 'Acme Corp', slug: 'acme' });
await tenant.runAsTenant('acme', () => tenant.db('users').insert({ name: 'Rahul' }));

const result = await tenant.deleteTenant('acme', { deleteData: true });
console.log(result.deletedDocuments);
await tenant.close();
// Output: 1
```

**What happened here?** Rahul was deleted first, then the tenant.

### Common Mistakes

- Expecting `tenant.migrate()` to run files. See [Migrations](guides.md#migrations).

### Advanced notes

With `tenantId`, `deleteData` checks **every** collection of the main database for `tenantId`. Your own collections count too, if they use that field name.

## The current tenant (context)

**Simple explanation:** `tenant.db()` always uses the current tenant. No tenant, no data.

```js
import { createTenant } from '@node-tenant/tenant-core';
import { createMongoAdapter } from '@node-tenant/tenant-mongodb';

const tenant = createTenant({ adapter: createMongoAdapter({ connection: 'mongodb://localhost:27017/myapp' }) });
try {
  await tenant.db('users').find(); // no request, no runAsTenant()
} catch (err) {
  console.log(err.message.slice(0, 39));
}
await tenant.close();
// Output: [tenant-core] No tenant context active.
```

**What happened here?** The adapter refused to return everyone's data.

### Common Mistakes

- Thinking `adapter.switchTo()` filters for you. With `tenantId` it returns the **shared** database.

### Advanced notes

More: [tenant-core: context](../tenant-core/concepts.md#the-current-tenant-context).
