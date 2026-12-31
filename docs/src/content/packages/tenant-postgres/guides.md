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
import { createPostgresAdapter } from '@node-tenant/tenant-postgres';

async function demo(strategy) {
  const tenant = createTenant({
    strategy,
    adapter: createPostgresAdapter({ connection: 'postgres://user:pass@localhost:5432/myapp' }),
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

**Simple explanation:** `tenant.db()` handles daily work. For real columns, joins and reports, write SQL with the `pg` pool.

With one schema per tenant, you need no tenant filter:

```js
import { createTenant } from '@node-tenant/tenant-core';
import { createPostgresAdapter } from '@node-tenant/tenant-postgres';

const adapter = createPostgresAdapter({
  connection: 'postgres://user:pass@localhost:5432/myapp',
  migrationsFolder: './migrations', // has 001_create_invoices.sql, see "Migrations" below
});
const tenant = createTenant({ strategy: 'schema', resolver: 'subdomain', adapter });

const acme = await tenant.ensureTenant({ name: 'Acme Corp', slug: 'acme' });
await tenant.migrate('acme');
const pool = await adapter.switchTo(acme); // pg Pool, search_path = tenant_acme
await pool.query('INSERT INTO invoices (id, amount) VALUES ($1, $2), ($3, $4)', [1, 50, 2, 500]);
const { rows } = await pool.query('SELECT * FROM invoices WHERE amount > $1', [100]);
console.log(rows);
await tenant.close();
// Output: [ { id: 2, amount: 500 } ]
```

**What happened here?** `switchTo()` gave us a pool that looks into `tenant_acme` by itself.

With the `tenantId` strategy, **you** add the tenant filter:

```js
import { createTenant } from '@node-tenant/tenant-core';
import { createPostgresAdapter } from '@node-tenant/tenant-postgres';

const adapter = createPostgresAdapter({ connection: 'postgres://user:pass@localhost:5432/myapp' });
const tenant = createTenant({ strategy: 'tenantId', adapter });
const acme = await tenant.ensureTenant({ name: 'Acme Corp', slug: 'acme' });

const pool = await adapter.switchTo(acme); // the shared pool: nothing is filtered for you
await pool.query('CREATE TABLE IF NOT EXISTS orders (id INT PRIMARY KEY, tenant_id VARCHAR(64) NOT NULL, total INT NOT NULL)');
await pool.query('INSERT INTO orders VALUES (1, $1, 500), (2, $2, 900)', [acme.id, 'another-tenant']);

await tenant.runAsTenant('acme', async () => {
  const { rows } = await pool.query('SELECT id, total FROM orders WHERE tenant_id = $1', [tenant.currentOrThrow().id]);
  console.log(rows);
});
await tenant.close();
// Output: [ { id: 1, total: 500 } ]
```

**What happened here?** The table has orders of two tenants. The `tenant_id` filter returned only Acme's.

### Common Mistakes

- Forgetting `tenant_id` in one query. This is a data leak.
- Putting values into the SQL text. Always use `$1` parameters. Otherwise attackers can change your query (SQL injection).

### Advanced notes

- `CREATE TABLE` in the code keeps this example short. In your app, use a migration.
- An index for your own tables should start with `tenant_id`.
- PostgreSQL has Row Level Security as a second safety net. This package does not set it up.

## Delete rows of your own tables

**Simple explanation:** With `tenantId`, `deleteTenant()` does not know your own tables. Tell it with a cleaner function.

```js
import { createTenant, registerTenantDataCleaner } from '@node-tenant/tenant-core';
import { createPostgresAdapter } from '@node-tenant/tenant-postgres';

const adapter = createPostgresAdapter({ connection: 'postgres://user:pass@localhost:5432/myapp' });
const tenant = createTenant({ strategy: 'tenantId', adapter });
const acme = await tenant.ensureTenant({ name: 'Acme Corp', slug: 'acme' });
const pool = await adapter.switchTo(acme);
await pool.query('CREATE TABLE IF NOT EXISTS orders (id INT PRIMARY KEY, tenant_id VARCHAR(64) NOT NULL)');
await pool.query('INSERT INTO orders VALUES (1, $1), (2, $1)', [acme.id]);

registerTenantDataCleaner(async () => {
  const result = await pool.query('DELETE FROM orders WHERE tenant_id = $1', [tenant.currentOrThrow().id]);
  return result.rowCount;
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
import { createPostgresAdapter } from '@node-tenant/tenant-postgres';

const tenant = createTenant({
  strategy: 'schema', // each tenant gets its own schema: tenant_acme, tenant_globex, ...
  resolver: 'subdomain',
  adapter: createPostgresAdapter({
    connection: 'postgres://user:pass@localhost:5432/myapp',
    migrationsFolder: './migrations',
  }),
});

const globex = await tenant.ensureTenant({ name: 'Globex Inc', slug: 'globex' });
await tenant.migrate('globex'); // running it again runs only new files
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

### Advanced notes

- With `tenantId`, the files run once for the shared database. Your tables then need a `tenant_id` column.
- `migrateAll()` stops at the first error. Tenants before it are done. Fix the file and run it again.
- If a statement in a file fails, PostgreSQL undoes the whole file. This is not true for files that contain their own `COMMIT`.
- `CREATE INDEX CONCURRENTLY` needs a file of its own, with one statement.
- Since 0.2.5 a file and its record in `_tenant_migrations` are saved in one transaction: a failed run saves nothing and can be repeated. A file that can't run in a transaction is saved first and recorded afterwards.
- There are no "down" migrations. To undo something, write a new file.

## Transactions

**Simple explanation:** A transaction means "all or nothing". `tenant.db()` has none across calls. Use the `pg` pool.

```js
import { createTenant } from '@node-tenant/tenant-core';
import { createPostgresAdapter } from '@node-tenant/tenant-postgres';

const adapter = createPostgresAdapter({ connection: 'postgres://user:pass@localhost:5432/myapp', migrationsFolder: './migrations' });
const tenant = createTenant({ strategy: 'schema', adapter });
const acme = await tenant.ensureTenant({ name: 'Acme Corp', slug: 'acme' });
await tenant.migrate('acme');

const pool = await adapter.switchTo(acme);
const client = await pool.connect(); // one connection for the whole transaction
try {
  await client.query('BEGIN');
  await client.query('INSERT INTO invoices VALUES (1, 100)');
  await client.query('INSERT INTO invoices VALUES (1, 200)'); // same id: fails
  await client.query('COMMIT');
} catch (err) {
  await client.query('ROLLBACK');
  console.log('undone:', err.code);
} finally {
  client.release(); // give the connection back
}
console.log((await pool.query('SELECT * FROM invoices')).rows.length);
await tenant.close();
// Output:
// undone: 23505
// 0
```

**What happened here?** The second insert failed, so the first one was undone too.

### Common Mistakes

- Using `pool.query('BEGIN')`. Each `pool.query()` can use another connection. Use `pool.connect()`.
- Forgetting `client.release()`. After some requests, the pool is empty and the app hangs.
- Calling `tenant.db()` inside and expecting it to join your transaction. It does not.

### Advanced notes

One `tenant.db().update()` call is a transaction by itself.

## Connections and cleanup

**Simple explanation:** A pool is a group of open connections that are used again. Opening a connection is slow, so pools keep them.

| Pool | When it is created |
|---|---|
| Main pool | With the adapter. Used for the tenant list and `tenantId` tenants. |
| One pool per `schema` tenant | On `switchTo()` or `migrate()`. `tenant.db()` uses the main pool. |
| One pool per `database` tenant | On first use |

```js
import { createTenant } from '@node-tenant/tenant-core';
import { createPostgresAdapter } from '@node-tenant/tenant-postgres';

const tenant = createTenant({ adapter: createPostgresAdapter({ connection: 'postgres://user:pass@localhost:5432/myapp' }) });

process.once('SIGTERM', async () => {
  await tenant.close(); // closes all pools
  process.exit(0);
});
```

**What happened here?** When the server stops, all connections are given back.

Each pool opens up to 10 connections, the default of `pg`. The adapter has no option to change it.

### Common Mistakes

- Closing the pool from `switchTo()` yourself. The adapter still uses it. Call `tenant.close()`.
- Forgetting `tenant.close()` in scripts. The script does not end.

### Advanced notes

Pools of tenants stay open until `tenant.close()`, or until the tenant is deleted. With 50 `database` tenants, plan for up to 510 connections.

## Background jobs, queues and cache

**Simple explanation:** A worker has no request. Tell it which tenant to use.

```js
import { createTenant, tenantCacheKey } from '@node-tenant/tenant-core';
import { createPostgresAdapter } from '@node-tenant/tenant-postgres';

const tenant = createTenant({ adapter: createPostgresAdapter({ connection: 'postgres://user:pass@localhost:5432/myapp' }) });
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

**Simple explanation:** This is the older way, with `createPostgresDatabaseAdapter`. Every method validates the tenant slug (`^[a-z0-9_]+$`) before any SQL. New apps should use `createPostgresAdapter()`.

```js
import pg from 'pg';
import { createTenant } from '@node-tenant/tenant-core';
import { createPostgresAdapter, createPostgresDatabaseAdapter } from '@node-tenant/tenant-postgres';

const adminPool = new pg.Pool({ connectionString: 'postgres://user:pass@localhost:5432/myapp' });
const databases = createPostgresDatabaseAdapter({ adminPool });
const { storage, close } = createPostgresAdapter({ connection: 'postgres://user:pass@localhost:5432/myapp' });

const tenant = createTenant({ strategy: 'schema', storage, database: databases });
const acme = await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' }); // CREATE SCHEMA "acme"

const client = await databases.switchTenant(acme);
console.log((await client['query']('SELECT current_schema() AS schema')).rows[0].schema);
client['release']();
await close();
await adminPool.end();
// Output: acme
```

**What happened here?** The old function names the schema `acme`, without a prefix. You release the client and close the pool yourself.

### Common Mistakes

- Expecting `tenant.db()` or `tenant.migrate()` here. They need `createPostgresAdapter()`.
- Mixing old and new functions for the same tenants. Their rules for names and migrations differ.

### Advanced notes

The old `migrateTenant(tenant, folder)` does not remember which files ran. Every call runs all files again.
