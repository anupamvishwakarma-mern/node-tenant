# Concepts


The big ideas live in [tenant-core: Concepts](../tenant-core/concepts.md). This page shows what they mean in MySQL.

## Tenancy model and isolation

**Simple explanation:** The strategy decides where a tenant's rows live.

| Strategy | Like | Where the rows are |
|---|---|---|
| `tenantId` | One room, name tags | `users` with a `tenant_id` column |
| `schema` | — | Not supported. In MySQL, a schema is a database. |
| `database` | Own house | `users` in the database `tenant_acme` |

```js
import { createMysqlAdapter } from '@node-tenant/tenant-mysql';

const adapter = createMysqlAdapter({ connection: 'mysql://user:pass@localhost:3306/myapp' });
console.log(adapter.displayName, adapter.capabilities);
await adapter.close();
// Output: MySQL { tenantId: true, schema: false, database: true, migrations: true }
```

**What happened here?** MySQL supports tenantId and one database per tenant. It has no separate schemas.

Asking for `schema` stops the app at startup:

```js
import { createTenant } from '@node-tenant/tenant-core';
import { createMysqlAdapter } from '@node-tenant/tenant-mysql';

try {
  createTenant({
    strategy: 'schema', // on MySQL, schema = database, so this does not work
    resolver: 'subdomain',
    adapter: createMysqlAdapter({ connection: 'mysql://user:pass@localhost:3306/myapp' }),
  });
} catch (err) {
  console.log(err.message);
}
// Output: MySQL does not support the 'schema' strategy (MySQL schemas are databases). Use strategy: 'tenantId' or 'database'. See: https://node-tenant.com/docs/database-support
```

**What happened here?** In MySQL a schema is a database. The app stops at startup with a clear message — never later, mid-query.

Which one should you pick?

| You want | Pick |
|---|---|
| The simplest start, many small tenants | `tenantId` |
| Own backups and strong separation, few tenants | `database` |

### Common Mistakes

- Changing `dbPrefix` later. The app then looks in new, empty places.
- Expecting existing tenants to move when you change `strategy`. Only new tenants use it.

### Advanced notes

- The tenant list always stays in the main database.
- `tenant.db()` saves each document as JSON in a `data` column. For real columns, use [your own tables](guides.md#your-own-tables-and-sql).

## Tenant identification

**Simple explanation:** The adapter keeps the tenant list. The resolver uses it to find the tenant of a request.

```js
import { createTenant } from '@node-tenant/tenant-core';
import { createMysqlAdapter } from '@node-tenant/tenant-mysql';

const tenant = createTenant({
  resolver: 'header', // 'subdomain' | 'domain' | 'path' | 'header' | your own function
  adapter: createMysqlAdapter({ connection: 'mysql://user:pass@localhost:3306/myapp' }),
});
const acme = await tenant.ensureTenant({ name: 'Acme Corp', slug: 'acme' });

const found = await tenant.resolver({ headers: { 'x-tenant-id': 'acme' } });
console.log(found.tenantId === acme.id);
await tenant.close();
// Output: true
```

**What happened here?** The resolver looked for `acme` in the `tenants` table.

All resolvers, JWT and custom domains: [tenant-core: Tenant identification](../tenant-core/concepts.md#tenant-identification).

### Common Mistakes

- Trusting the header for public traffic. Any client can send it.

### Advanced notes

`tenants.id`, `tenants.slug` and `tenant_domains.domain` are unique and have an index.

## Tenant lifecycle

**Simple explanation:** Create, migrate, use, pause, delete. The adapter does the database part.

| Action | `tenantId` | `database` |
|---|---|---|
| `addTenant()` | Adds a row to `tenants` | Also creates the database |
| `migrate(id)` | Runs new files in the main database | Runs new files in the tenant's database |
| `deleteTenant(id)` | Removes the `tenants` row only | Removes the row and **drops the database** |
| `deleteTenant(id, { deleteData: true })` | Also deletes the rows of `tenant.db()` tables | Same as above |

> **Warning:** with `database`, `deleteTenant()` drops all data of the tenant, even without `deleteData`. Make a backup first.

```js
import { createTenant } from '@node-tenant/tenant-core';
import { createMysqlAdapter } from '@node-tenant/tenant-mysql';

const tenant = createTenant({ adapter: createMysqlAdapter({ connection: 'mysql://user:pass@localhost:3306/myapp' }) });
await tenant.ensureTenant({ name: 'Acme Corp', slug: 'acme' });
await tenant.runAsTenant('acme', () => tenant.db('users').insert({ name: 'Rahul' }));

const result = await tenant.deleteTenant('acme', { deleteData: true });
console.log(result.deletedDocuments, await tenant.getTenant('acme'));
await tenant.close();
// Output: 1 null
```

**What happened here?** Rahul was deleted first, then the tenant.

### Common Mistakes

- Expecting `deleteData` to clean **your own** tables with the `tenantId` strategy. It only knows tables made by `tenant.db()`. See [the guide](guides.md#delete-rows-of-your-own-tables).
- Forgetting `migrate()` for a new tenant. It is not automatic.

### Advanced notes

If `addTenant()` can't create the database, check the rights of your database user.

## The current tenant (context)

**Simple explanation:** `tenant.db()` always uses the current tenant. No tenant, no data.

```js
import { createTenant } from '@node-tenant/tenant-core';
import { createMysqlAdapter } from '@node-tenant/tenant-mysql';

const tenant = createTenant({ adapter: createMysqlAdapter({ connection: 'mysql://user:pass@localhost:3306/myapp' }) });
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

- Thinking `adapter.switchTo()` filters for you. With `tenantId` it returns the **shared** pool.

### Advanced notes

More: [tenant-core: context](../tenant-core/concepts.md#the-current-tenant-context).
