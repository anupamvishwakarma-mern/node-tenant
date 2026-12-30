# API reference


## createPostgresAdapter

**Simple explanation:** Creates the adapter for `createTenant({ adapter })`.

`createPostgresAdapter({ connection, dbPrefix?, migrationsFolder?, pool?, extensionsSchema?, adoptExisting? })` → `TenantDBAdapter`

It throws without `connection`, and for an unsafe `dbPrefix`.

```js
import { createPostgresAdapter } from '@node-tenant/tenant-postgres';

const adapter = createPostgresAdapter({ connection: 'postgres://user:pass@localhost:5432/myapp' });
console.log(adapter.scope({ status: 'open' }, 't1'));
await adapter.close();
// Output: { status: 'open', tenant_id: 't1' }
```

**What happened here?** `scope()` added the tenant to a plain object, for use with a query builder.

| Member | What it does |
|---|---|
| `storage` | The tenant list |
| `capabilities` | What the database supports |
| `switchTo(tenant)` | `Promise` of a `pg` pool. For schema tenants, it looks into their schema. |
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

## tenant.db on PostgreSQL

**Simple explanation:** The six functions are the same on every database. They are described in [tenant-core: Data API](../tenant-core/api.md#data-api).

```js
import { createTenant } from '@node-tenant/tenant-core';
import { createPostgresAdapter } from '@node-tenant/tenant-postgres';

const tenant = createTenant({ adapter: createPostgresAdapter({ connection: 'postgres://user:pass@localhost:5432/myapp' }) });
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
| `data` | Your fields, as `JSONB` |

### Common Mistakes

- A date in a document. It comes back as text. Use `new Date(value)`.
- Using a table from your migrations in `tenant.db()`. It needs the four columns above.

### Advanced notes

Names such as `tenants` and `audit_logs` are reserved.

## createPostgresDatabaseAdapter

**Simple explanation:** The older function, for [manual wiring](guides.md#manual-wiring).

`createPostgresDatabaseAdapter({ adminPool, getTenantPool?, template? })` → `DatabaseAdapter`

Since 0.2.4 it refuses a `schema` tenant with the slug `public`, `information_schema` or `pg_…`. With 0.2.3 and older, deleting such a tenant drops a shared schema.

| Parameter | Type | Default |
|---|---|---|
| `adminPool` | `pg` pool | — |
| `getTenantPool` | `(slug) => pool` | `schema`: `adminPool` is used. `database`: required for `switchTenant()`, `migrateTenant()` and `seedTenant()` |
| `template` | `string` | `'template1'` |

| Method | Note |
|---|---|
| `createTenantDatabase(tenant)` / `deleteTenantDatabase(tenant)` | Runs `CREATE` / `DROP` |
| `switchTenant(tenant)` | Returns a client. You must release it. |
| `migrateTenant(tenant, folder)` | Runs **all** files, every time |
| `migrateAll()` | Throws. Loop over your tenants. |
| `seedTenant(tenant, seedFn)` | Calls your function |

```js
import { createPostgresDatabaseAdapter } from '@node-tenant/tenant-postgres';

console.log(typeof createPostgresDatabaseAdapter);
// Output: function
```

### Common Mistakes

- Using it in a new app. `createPostgresAdapter()` does more, with less code.

### Advanced notes

The database name is always `tenant_<slug>`. There is no prefix option.
Never build `template` from user input. It goes into the SQL text.

## createPostgresDialect

**Simple explanation:** The inner part of the adapter. You need it only to build your own adapter.

`createPostgresDialect(connection)` → `SqlDialect`

```js
import { createSqlAdapter } from '@node-tenant/tenant-core/sql';
import { createPostgresDialect } from '@node-tenant/tenant-postgres';

const adapter = createSqlAdapter(createPostgresDialect('postgres://user:pass@localhost:5432/myapp'), { dbPrefix: 'demo_' });
console.log(adapter.name);
await adapter.close();
// Output: postgres
```

**What happened here?** This is what `createPostgresAdapter()` does inside.

### Common Mistakes

- Using the dialect for daily queries. Use `tenant.db()` or `switchTo()`.

### Advanced notes

Types: `PostgresAdapterOptions`, `PostgresDatabaseAdapterOptions`.
