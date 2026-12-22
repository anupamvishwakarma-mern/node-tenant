# Guides


## Use it with other packages

**Simple explanation:** You need only `tenant-core` and this package. Express works through `tenant.middleware()`.

| Package | Do you need it? |
|---|---|
| [`tenant-core`](/docs/tenant-core) | Yes |
| A `tenant-storage-*` package | No. The tenant list is built in. |
| [`tenant-express`](/docs/tenant-express) | Optional |
| [`tenant-prisma`](/docs/tenant-prisma) | Use it **instead**, when your app uses Prisma |

The strategy can come from the environment. Your routes stay the same:

```js
import { createTenant } from '@node-tenant/tenant-core';
import { createSqlServerAdapter } from '@node-tenant/tenant-sqlserver';

async function demo(strategy) {
  const tenant = createTenant({
    strategy,
    adapter: createSqlServerAdapter({ connection: 'mssql://user:pass@localhost:1433/myapp?encrypt=false' }),
  });
  const slug = `shop_${strategy.toLowerCase()}`;
  await tenant.ensureTenant({ name: slug, slug });
  await tenant.runAsTenant(slug, async () => {
    await tenant.db('users').insert({ name: 'Rahul' });
    console.log(strategy, await tenant.db('users').count());
  });
  await tenant.close();
}

await demo('tenantId');
await demo('database');
// Output:
// tenantId 1
// database 1
```

**What happened here?** The same code ran on a shared table and on a separate database.

### Common Mistakes

- Creating one adapter per request. Create it once, in `tenant.js`.

### Advanced notes

A complete Express app is in the [Quick Start](getting-started.md#quick-start).

## Your own tables and SQL

**Simple explanation:** `tenant.db()` handles daily work. For real columns, joins and reports, write SQL with the `mssql` pool.

With one schema per tenant, you need no tenant filter:

```js
import { createTenant } from '@node-tenant/tenant-core';
import { createSqlServerAdapter } from '@node-tenant/tenant-sqlserver';

const adapter = createSqlServerAdapter({
  connection: 'mssql://user:pass@localhost:1433/myapp?encrypt=false',
  migrationsFolder: './migrations', // has 001_create_invoices.sql, see "Migrations" below
});
const tenant = createTenant({ strategy: 'schema', resolver: 'subdomain', adapter });

const acme = await tenant.ensureTenant({ name: 'Acme Corp', slug: 'acme' });
await tenant.migrate('acme');
const pool = await adapter.switchTo(acme); // mssql ConnectionPool on the main database
await pool.request().query('INSERT INTO [tenant_acme].[invoices] (id, amount) VALUES (1, 50), (2, 500)');
const result = await pool.request()
  .input('min', 100)
  .query('SELECT * FROM [tenant_acme].[invoices] WHERE amount > @min'); // you write the schema name yourself
console.log(result.recordset);
await tenant.close();
// Output: [ { id: 2, amount: 500 } ]
```

**What happened here?** SQL Server has no automatic schema for a connection. So we wrote `[tenant_acme]` in the query.

With the `tenantId` strategy, **you** add the tenant filter:

```js
import { createTenant } from '@node-tenant/tenant-core';
import { createSqlServerAdapter } from '@node-tenant/tenant-sqlserver';

const adapter = createSqlServerAdapter({ connection: 'mssql://user:pass@localhost:1433/myapp?encrypt=false' });
const tenant = createTenant({ strategy: 'tenantId', adapter });
const acme = await tenant.ensureTenant({ name: 'Acme Corp', slug: 'acme' });

const pool = await adapter.switchTo(acme); // the shared pool: nothing is filtered for you
await pool.request().query('CREATE TABLE orders (id INT PRIMARY KEY, tenant_id VARCHAR(64) NOT NULL, total INT NOT NULL)');
await pool.request().input('acme', acme.id).query("INSERT INTO orders VALUES (1, @acme, 500), (2, 'another-tenant', 900)");

await tenant.runAsTenant('acme', async () => {
  const result = await pool.request()
    .input('tenantId', tenant.currentOrThrow().id)
    .query('SELECT id, total FROM orders WHERE tenant_id = @tenantId');
  console.log(result.recordset);
});
await tenant.close();
// Output: [ { id: 1, total: 500 } ]
```

**What happened here?** The table has orders of two tenants. The `tenant_id` filter returned only Acme's.

### Common Mistakes

- Forgetting `tenant_id` in one query. This is a data leak.
- Putting values into the SQL text. Always use `@name` parameters. Otherwise attackers can change your query (SQL injection).

### Advanced notes

- `CREATE TABLE` in the code keeps this example short. In your app, use a migration.
- An index for your own tables should start with `tenant_id`.

## Delete rows of your own tables

**Simple explanation:** With `tenantId`, `deleteTenant()` does not know your own tables. Tell it with a cleaner function.

```js
import { createTenant, registerTenantDataCleaner } from '@node-tenant/tenant-core';
import { createSqlServerAdapter } from '@node-tenant/tenant-sqlserver';

const adapter = createSqlServerAdapter({ connection: 'mssql://user:pass@localhost:1433/myapp?encrypt=false' });
const tenant = createTenant({ strategy: 'tenantId', adapter });
const acme = await tenant.ensureTenant({ name: 'Acme Corp', slug: 'acme' });
const pool = await adapter.switchTo(acme);
await pool.request().query('CREATE TABLE orders (id INT PRIMARY KEY, tenant_id VARCHAR(64) NOT NULL)');
await pool.request().input('acme', acme.id).query('INSERT INTO orders VALUES (1, @acme), (2, @acme)');

registerTenantDataCleaner(async () => {
  const result = await pool.request()
    .input('tenantId', tenant.currentOrThrow().id)
    .query('DELETE FROM orders WHERE tenant_id = @tenantId');
  return result.rowsAffected[0];
});

console.log((await tenant.deleteTenant('acme', { deleteData: true })).deletedDocuments);
await tenant.close();
// Output: 2
```

**What happened here?** The cleaner ran as Acme, before the tenant was removed. It returned the number of deleted rows.

### Common Mistakes

- Calling `registerTenantDataCleaner()` inside a route. Call it once, when the app starts.

### Advanced notes

If a cleaner throws, the tenant stays. Fix the problem and call `deleteTenant()` again.

## Migrations

**Simple explanation:** A migration is a file that changes your tables. Put `.sql` files in a folder. They run in name order, once per tenant (tracked in `_tenant_migrations`).

```sql
-- migrations/001_create_invoices.sql
CREATE TABLE invoices (id INT PRIMARY KEY, amount INT NOT NULL);
```

```js
import { createTenant } from '@node-tenant/tenant-core';
import { createSqlServerAdapter } from '@node-tenant/tenant-sqlserver';

const tenant = createTenant({
  strategy: 'schema', // each tenant gets its own schema: [tenant_acme], [tenant_globex], ...
  resolver: 'subdomain',
  adapter: createSqlServerAdapter({
    connection: 'mssql://user:pass@localhost:1433/myapp?encrypt=false',
    migrationsFolder: './migrations',
  }),
});

const globex = await tenant.ensureTenant({ name: 'Globex Inc', slug: 'globex' }); // CREATE SCHEMA [tenant_globex]
await tenant.migrate('globex'); // CREATE TABLE invoices ... lands in [tenant_globex]
console.log('migrated', globex.slug, globex.strategy);
await tenant.close();
// Output: migrated globex schema
```

**What happened here?** Globex got its own schema, and the migration created its tables inside it.

Run all tenants in your deploy script:

```js
import { tenant } from './tenant.js';

await tenant.migrateAll(); // every tenant, only new files
await tenant.close();
```

**What happened here?** The tenants were migrated one after the other.

### Common Mistakes

- Changing a file that already ran. It does not run again. Write a new file.
- Names such as `1_a.sql` and `10_b.sql`. They sort as text. Use `001_`, `002_`.
- Running `migrateAll()` from two servers at the same time. Run it once per deploy.
- `GO` in a file. `GO` is a command of the Microsoft tools, not SQL. Use one file per batch.

### Advanced notes

- With `tenantId`, the files run once for the shared database. Your tables then need a `tenant_id` column.
- `migrateAll()` stops at the first error. Tenants before it are done. Fix the file and run it again.
- If a statement in a file fails, the statements before it can stay. Use small files with checks such as `IF OBJECT_ID(...) IS NULL`.
- With the `schema` strategy, files run as a user without login: `tenant_acme_migrator`. Unqualified names then land in the tenant's schema.
- There are no "down" migrations. To undo something, write a new file.

## Transactions

**Simple explanation:** A transaction means "all or nothing". `tenant.db()` has none across calls. Use the `mssql` pool.

```js
import sql from 'mssql';
import { createTenant } from '@node-tenant/tenant-core';
import { createSqlServerAdapter } from '@node-tenant/tenant-sqlserver';

const adapter = createSqlServerAdapter({ connection: 'mssql://user:pass@localhost:1433/myapp?encrypt=false', migrationsFolder: './migrations' });
const tenant = createTenant({ strategy: 'database', adapter });
const acme = await tenant.ensureTenant({ name: 'Acme Corp', slug: 'acme' });
await tenant.migrate('acme');

const pool = await adapter.switchTo(acme);
const transaction = new sql.Transaction(pool);
await transaction.begin();
try {
  await new sql.Request(transaction).query('INSERT INTO invoices VALUES (1, 100)');
  await new sql.Request(transaction).query('INSERT INTO invoices VALUES (1, 200)'); // same id: fails
  await transaction.commit();
} catch (err) {
  await transaction.rollback();
  console.log('undone:', err.number);
}
console.log((await pool.request().query('SELECT * FROM invoices')).recordset.length);
await tenant.close();
// Output:
// undone: 2627
// 0
```

**What happened here?** The second insert failed, so the first one was undone too.

### Common Mistakes

- Using `pool.request()` inside the transaction. Use `new sql.Request(transaction)`.
- Calling `tenant.db()` inside and expecting it to join your transaction. It does not.

### Advanced notes

One `tenant.db().update()` call is a transaction by itself.

## Connections and cleanup

**Simple explanation:** A pool is a group of open connections that are used again. Opening a connection is slow, so pools keep them.

| Pool | When it is created |
|---|---|
| Main pool | With the adapter. Used for the tenant list and `tenantId` tenants. |
| `schema` tenants | No extra pool. They use the main pool. |
| One pool per `database` tenant | On first use |

```js
import { createTenant } from '@node-tenant/tenant-core';
import { createSqlServerAdapter } from '@node-tenant/tenant-sqlserver';

const tenant = createTenant({ adapter: createSqlServerAdapter({ connection: 'mssql://user:pass@localhost:1433/myapp?encrypt=false' }) });

process.once('SIGTERM', async () => {
  await tenant.close(); // closes all pools
  process.exit(0);
});
```

**What happened here?** When the server stops, all connections are given back.

Each pool opens up to 10 connections, the default of `mssql`. The adapter has no option to change it.

### Common Mistakes

- Closing the pool from `switchTo()` yourself. The adapter still uses it. Call `tenant.close()`.
- Forgetting `tenant.close()` in scripts. The script does not end.

### Advanced notes

Pools of tenants stay open until `tenant.close()`, or until the tenant is deleted. With 50 `database` tenants, plan for up to 510 connections.

## Background jobs, queues and cache

**Simple explanation:** A worker has no request. Tell it which tenant to use.

```js
import { createTenant, tenantCacheKey } from '@node-tenant/tenant-core';
import { createSqlServerAdapter } from '@node-tenant/tenant-sqlserver';

const tenant = createTenant({ adapter: createSqlServerAdapter({ connection: 'mssql://user:pass@localhost:1433/myapp?encrypt=false' }) });
const acme = await tenant.ensureTenant({ name: 'Acme Corp', slug: 'acme' });

const job = { tenantId: acme.id, name: 'Priya' }; // from your queue
await tenant.runAsTenant(job.tenantId, async () => {
  await tenant.db('users').insert({ name: job.name });
  console.log(tenantCacheKey('users') === `tenant:${acme.id}:users`);
});
await tenant.close();
// Output: true
```

**What happened here?** The job saved Priya for Acme. The cache key contains the tenant.

More: [tenant-core: jobs](../tenant-core/guides.md#background-jobs-and-queues) and [cache](../tenant-core/guides.md#cache).

### Common Mistakes

- Using one cache key for all tenants.

### Advanced notes

Each worker process has its own pools. Count them for the connection limit of your server.

## Manual wiring

**Simple explanation:** This is the older way, with `createSQLServerDatabaseAdapter`. Every method validates the tenant slug (`^[a-z0-9_]+$`) before any SQL. New apps should use `createSqlServerAdapter()`.

```js
import sql from 'mssql';
import { createSQLServerDatabaseAdapter, parseSqlServerUrl } from '@node-tenant/tenant-sqlserver';

const adminPool = await new sql.ConnectionPool(parseSqlServerUrl(process.env.DATABASE_URL)).connect();
export const databases = createSQLServerDatabaseAdapter({ adminPool });
// pass it on: createTenant({ strategy: 'database', storage, database: databases })
```

**What happened here?** You create the pool yourself and close it yourself.

### Common Mistakes

- Expecting `tenant.db()` or `tenant.migrate()` here. They need `createSqlServerAdapter()`.
- Mixing old and new functions for the same tenants. Their rules for names and migrations differ.

### Advanced notes

The old `migrateTenant(tenant, folder)` does not remember which files ran. Every call runs all files again.
For `schema` tenants, the files run as a database user of that schema, so `CREATE TABLE notes` creates `acme.notes`. The login of `adminPool` must be allowed to create users.

For `database` tenants without `getTenantPool`, `switchTenant()` returns a pool that the adapter opened for `tenant_<slug>`. Close it yourself with `pool.close()` when the app stops.
