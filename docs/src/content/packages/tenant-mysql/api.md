# API reference


## createMysqlAdapter

**Simple explanation:** Creates the adapter for `createTenant({ adapter })`.

`createMysqlAdapter({ connection, dbPrefix?, migrationsFolder?, pool?, adoptExisting? })` → `TenantDBAdapter`

It throws without `connection`, and for an unsafe `dbPrefix`.

```js
import { createMysqlAdapter } from '@node-tenant/tenant-mysql';

const adapter = createMysqlAdapter({ connection: 'mysql://user:pass@localhost:3306/myapp' });
console.log(adapter.scope({ status: 'open' }, 't1'));
await adapter.close();
// Output: { status: 'open', tenant_id: 't1' }
```

**What happened here?** `scope()` added the tenant to a plain object, for use with a query builder.

| Member | What it does |
|---|---|
| `storage` | The tenant list |
| `capabilities` | What the database supports |
| `switchTo(tenant)` | `Promise` of a `mysql2` pool. For database tenants, it uses their database. |
| `scope(filter, tenantId)` | Adds `tenant_id` to an object. Throws if the object has another `tenant_id` |
| `provision(tenant)` | Creates the tenant's database |
| `deprovision(tenant)` | **Drops** the tenant's database |
| `migrate(tenant, folder?)` | Runs new migration files |
| `migrateAll(folder?)` | The same for every tenant |
| `deleteTenantData(tenant)` | Deletes the tenant's rows in `tenant.db()` tables (`tenantId` strategy) |
| `collection(name, getContext)` | Used by `tenant.db()` |
| `close()` | Closes all pools |

### Common Mistakes

- Calling `deprovision()` to "disconnect". It deletes data.

### Advanced notes

`tenant-core` calls most of these for you. You mainly need `switchTo()`.

## tenant.db on MySQL

**Simple explanation:** The six functions are the same on every database. They are described in [tenant-core: Data API](../tenant-core/api.md#data-api).

```js
import { createTenant } from '@node-tenant/tenant-core';
import { createMysqlAdapter } from '@node-tenant/tenant-mysql';

const tenant = createTenant({ adapter: createMysqlAdapter({ connection: 'mysql://user:pass@localhost:3306/myapp' }) });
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

**What happened here?** The adapter created a `notes` table on first use.

| Column | Contents |
|---|---|
| `seq` | Insert order |
| `id` | The document's id (a UUID) |
| `tenant_id` | The tenant |
| `data` | Your fields, as `JSON` |

### Common Mistakes

- A date in a document. It comes back as text. Use `new Date(value)`.
- Using a table from your migrations in `tenant.db()`. It needs the four columns above.

### Advanced notes

Names such as `tenants` and `audit_logs` are reserved.

## createMySQLDatabaseAdapter

**Simple explanation:** The older function, for [manual wiring](guides.md#manual-wiring).

`createMySQLDatabaseAdapter({ adminPool, getTenantPool? })` → `DatabaseAdapter`

| Parameter | Type | Default |
|---|---|---|
| `adminPool` | `mysql2` pool | — |
| `getTenantPool` | `(slug) => pool` | `adminPool` is used |

> `switchTenant()`, `migrateTenant()` and `seedTenant()` need [version 0.2.2 or newer](guides.md#manual-wiring).

| Method | Note |
|---|---|
| `createTenantDatabase(tenant)` / `deleteTenantDatabase(tenant)` | Runs `CREATE` / `DROP` |
| `switchTenant(tenant)` | Returns a connection. You must release it. |
| `migrateTenant(tenant, folder)` | Runs **all** files, every time |
| `migrateAll()` | Throws. Loop over your tenants. |
| `seedTenant(tenant, seedFn)` | Calls your function |

```js
import { createMySQLDatabaseAdapter } from '@node-tenant/tenant-mysql';

console.log(typeof createMySQLDatabaseAdapter);
// Output: function
```

### Common Mistakes

- Using it in a new app. `createMysqlAdapter()` does more, with less code.

### Advanced notes

The database name is always `tenant_<slug>`. There is no prefix option.

## createMysqlDialect

**Simple explanation:** The inner part of the adapter. You need it only to build your own adapter.

`createMysqlDialect(connection)` → `SqlDialect`

```js
import { createSqlAdapter } from '@node-tenant/tenant-core/sql';
import { createMysqlDialect } from '@node-tenant/tenant-mysql';

const adapter = createSqlAdapter(createMysqlDialect('mysql://user:pass@localhost:3306/myapp'), { dbPrefix: 'demo_' });
console.log(adapter.name);
await adapter.close();
// Output: mysql
```

**What happened here?** This is what `createMysqlAdapter()` does inside.

### Common Mistakes

- Using the dialect for daily queries. Use `tenant.db()` or `switchTo()`.

### Advanced notes

Types: `MysqlAdapterOptions`, `MySQLDatabaseAdapterOptions`.
