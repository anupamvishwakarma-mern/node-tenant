# API reference


## createSqlServerAdapter

**Simple explanation:** Creates the adapter for `createTenant({ adapter })`.

`createSqlServerAdapter({ connection, dbPrefix?, migrationsFolder? })` → `TenantDBAdapter`

It throws without `connection`, and for an unsafe `dbPrefix`.

```js
import { createSqlServerAdapter } from '@node-tenant/tenant-sqlserver';

const adapter = createSqlServerAdapter({ connection: 'mssql://user:pass@localhost:1433/myapp?encrypt=false' });
console.log(adapter.scope({ status: 'open' }, 't1'));
await adapter.close();
// Output: { status: 'open', tenant_id: 't1' }
```

**What happened here?** `scope()` added the tenant to a plain object, for use with a query builder.

| Member | What it does |
|---|---|
| `storage` | The tenant list |
| `capabilities` | What the database supports |
| `switchTo(tenant)` | `Promise` of a `mssql` pool. For schema tenants, it is the shared main pool. |
| `scope(filter, tenantId)` | Adds `tenant_id` to an object. Throws if the object has another `tenant_id` |
| `provision(tenant)` | Creates the tenant's schema or database |
| `deprovision(tenant)` | **Drops** the tenant's schema or database |
| `migrate(tenant, folder?)` | Runs new migration files |
| `migrateAll(folder?)` | The same for every tenant |
| `deleteTenantData(tenant)` | Deletes the tenant's rows in `tenant.db()` tables (`tenantId` strategy) |
| `collection(name, getContext)` | Used by `tenant.db()` |
| `close()` | Closes all pools |

### Common Mistakes

- Calling `deprovision()` to "disconnect". It deletes data.

### Advanced notes

`tenant-core` calls most of these for you. You mainly need `switchTo()`.

## tenant.db on SQL Server

**Simple explanation:** The six functions are the same on every database. They are described in [tenant-core: Data API](../tenant-core/api.md#data-api).

```js
import { createTenant } from '@node-tenant/tenant-core';
import { createSqlServerAdapter } from '@node-tenant/tenant-sqlserver';

const tenant = createTenant({ adapter: createSqlServerAdapter({ connection: 'mssql://user:pass@localhost:1433/myapp?encrypt=false' }) });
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
| `data` | Your fields, as JSON text |

### Common Mistakes

- A date in a document. It comes back as text. Use `new Date(value)`.
- Using a table from your migrations in `tenant.db()`. It needs the four columns above.

### Advanced notes

Names such as `tenants` and `audit_logs` are reserved.

## parseSqlServerUrl

**Simple explanation:** Turns a connection string into a config object for `mssql`.

`parseSqlServerUrl(connection)` → `mssql` config. It throws when the string does not start with `mssql://` or `sqlserver://`.

```js
import { parseSqlServerUrl } from '@node-tenant/tenant-sqlserver';

try {
  parseSqlServerUrl('postgres://localhost/myapp');
} catch (err) {
  console.log(err.message);
}
// Output: [tenant-sqlserver] connection must look like mssql://user:pass@host:1433/database
```

**What happened here?** The wrong kind of string gives a clear message.

### Common Mistakes

- Logging the result. It contains the password.

### Advanced notes

Useful when you create your own `mssql` pool with the same string.

## createSQLServerDatabaseAdapter

**Simple explanation:** The older function, for [manual wiring](guides.md#manual-wiring).

`createSQLServerDatabaseAdapter({ adminPool, getTenantPool? })` → `DatabaseAdapter`

| Parameter | Type | Default |
|---|---|---|
| `adminPool` | `mssql` pool | — |
| `getTenantPool` | `(slug) => pool` | `schema`: `adminPool`. `database`: the adapter opens a pool to `tenant_<slug>` with the config of `adminPool`. |

| Method | Note |
|---|---|
| `createTenantDatabase(tenant)` / `deleteTenantDatabase(tenant)` | Runs `CREATE` / `DROP` |
| `switchTenant(tenant)` | Returns a pool |
| `migrateTenant(tenant, folder)` | Runs **all** files, every time |
| `migrateAll()` | Throws. Loop over your tenants. |
| `seedTenant(tenant, seedFn)` | Calls your function |

```js
import { createSQLServerDatabaseAdapter } from '@node-tenant/tenant-sqlserver';

console.log(typeof createSQLServerDatabaseAdapter);
// Output: function
```

### Common Mistakes

- Using it in a new app. `createSqlServerAdapter()` does more, with less code.

### Advanced notes

The database name is always `tenant_<slug>`. There is no prefix option.

## createSqlServerDialect

**Simple explanation:** The inner part of the adapter. You need it only to build your own adapter.

`createSqlServerDialect(connection)` → `SqlDialect`

```js
import { createSqlAdapter } from '@node-tenant/tenant-core/sql';
import { createSqlServerDialect } from '@node-tenant/tenant-sqlserver';

const adapter = createSqlAdapter(createSqlServerDialect('mssql://user:pass@localhost:1433/myapp?encrypt=false'), { dbPrefix: 'demo_' });
console.log(adapter.name);
await adapter.close();
// Output: sqlserver
```

**What happened here?** This is what `createSqlServerAdapter()` does inside.

### Common Mistakes

- Using the dialect for daily queries. Use `tenant.db()` or `switchTo()`.

### Advanced notes

Types: `SqlServerAdapterOptions`, `SQLServerDatabaseAdapterOptions`.
