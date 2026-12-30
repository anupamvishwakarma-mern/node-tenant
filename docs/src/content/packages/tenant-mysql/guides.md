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
import { createMysqlAdapter } from '@node-tenant/tenant-mysql';

async function demo(strategy) {
  const tenant = createTenant({
    strategy,
    adapter: createMysqlAdapter({ connection: 'mysql://user:pass@localhost:3306/myapp' }),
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

**Simple explanation:** `tenant.db()` handles daily work. For real columns, joins and reports, write SQL with the `mysql2` pool.

With one database per tenant, you need no tenant filter:

```js
import { createTenant } from '@node-tenant/tenant-core';
import { createMysqlAdapter } from '@node-tenant/tenant-mysql';

const adapter = createMysqlAdapter({
  connection: 'mysql://user:pass@localhost:3306/myapp',
  migrationsFolder: './migrations', // has 001_create_invoices.sql, see "Migrations" below
});
const tenant = createTenant({ strategy: 'database', resolver: 'subdomain', adapter });

const acme = await tenant.ensureTenant({ name: 'Acme Corp', slug: 'acme' });
await tenant.migrate('acme');
const pool = await adapter.switchTo(acme); // mysql2/promise Pool on database tenant_acme
await pool.query('INSERT INTO invoices (id, amount) VALUES (?, ?), (?, ?)', [1, 50, 2, 500]);
const [rows] = await pool.query('SELECT * FROM invoices WHERE amount > ?', [100]);
console.log(rows);
await tenant.close();
// Output: [ { id: 2, amount: 500 } ]
```

**What happened here?** `switchTo()` gave us a pool on the database `tenant_acme`.

With the `tenantId` strategy, **you** add the tenant filter:

```js
import { createTenant } from '@node-tenant/tenant-core';
import { createMysqlAdapter } from '@node-tenant/tenant-mysql';

const adapter = createMysqlAdapter({ connection: 'mysql://user:pass@localhost:3306/myapp' });
const tenant = createTenant({ strategy: 'tenantId', adapter });
const acme = await tenant.ensureTenant({ name: 'Acme Corp', slug: 'acme' });

const pool = await adapter.switchTo(acme); // the shared pool: nothing is filtered for you
await pool.query('CREATE TABLE IF NOT EXISTS orders (id INT PRIMARY KEY, tenant_id VARCHAR(64) NOT NULL, total INT NOT NULL)');
await pool.query('INSERT INTO orders VALUES (1, ?, 500), (2, ?, 900)', [acme.id, 'another-tenant']);

await tenant.runAsTenant('acme', async () => {
  const [rows] = await pool.query('SELECT id, total FROM orders WHERE tenant_id = ?', [tenant.currentOrThrow().id]);
  console.log(rows);
});
await tenant.close();
// Output: [ { id: 1, total: 500 } ]
```

**What happened here?** The table has orders of two tenants. The `tenant_id` filter returned only Acme's.

### Common Mistakes

- Forgetting `tenant_id` in one query. This is a data leak.
- Putting values into the SQL text. Always use `?` parameters. Otherwise attackers can change your query (SQL injection).

### Advanced notes

- `CREATE TABLE` in the code keeps this example short. In your app, use a migration.
- An index for your own tables should start with `tenant_id`.

## Delete rows of your own tables

**Simple explanation:** With `tenantId`, `deleteTenant()` does not know your own tables. Tell it with a cleaner function.

```js
import { createTenant, registerTenantDataCleaner } from '@node-tenant/tenant-core';
import { createMysqlAdapter } from '@node-tenant/tenant-mysql';

const adapter = createMysqlAdapter({ connection: 'mysql://user:pass@localhost:3306/myapp' });
const tenant = createTenant({ strategy: 'tenantId', adapter });
const acme = await tenant.ensureTenant({ name: 'Acme Corp', slug: 'acme' });
const pool = await adapter.switchTo(acme);
await pool.query('CREATE TABLE IF NOT EXISTS orders (id INT PRIMARY KEY, tenant_id VARCHAR(64) NOT NULL)');
await pool.query('INSERT INTO orders VALUES (1, ?), (2, ?)', [acme.id, acme.id]);

registerTenantDataCleaner(async () => {
  const [result] = await pool.query('DELETE FROM orders WHERE tenant_id = ?', [tenant.currentOrThrow().id]);
  return result['affectedRows'];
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
import { createMysqlAdapter } from '@node-tenant/tenant-mysql';

const tenant = createTenant({
  strategy: 'database', // each tenant gets its own database: tenant_acme, tenant_globex, ...
  resolver: 'subdomain',
  adapter: createMysqlAdapter({
    connection: 'mysql://user:pass@localhost:3306/myapp',
    migrationsFolder: './migrations',
  }),
});

const globex = await tenant.ensureTenant({ name: 'Globex Inc', slug: 'globex' }); // CREATE DATABASE tenant_globex
await tenant.migrate('globex'); // running it again runs only new files
console.log('migrated', globex.slug, globex.strategy);
await tenant.close();
// Output: migrated globex database
```

**What happened here?** Globex got its own database, and the migration created its tables inside it.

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
- If a statement in a file fails, the statements before it **stay**. Use one change per file: MySQL can't undo a table change, and `IF NOT EXISTS` does not help `ALTER TABLE`. To repair a half-applied file, finish its remaining statements by hand, then mark it as applied in the tenant's database: `INSERT INTO _tenant_migrations (name, applied_at) VALUES ('002_add_total.sql', NOW(3));`
- The old `createMySQLDatabaseAdapter()` splits a file at every `;`, also inside a text value. Use `createMysqlAdapter()`.
- There are no "down" migrations. To undo something, write a new file.

## Transactions

**Simple explanation:** A transaction means "all or nothing". `tenant.db()` has none across calls. Use the `mysql2` pool.

```js
import { createTenant } from '@node-tenant/tenant-core';
import { createMysqlAdapter } from '@node-tenant/tenant-mysql';

const adapter = createMysqlAdapter({ connection: 'mysql://user:pass@localhost:3306/myapp', migrationsFolder: './migrations' });
const tenant = createTenant({ strategy: 'database', adapter });
const acme = await tenant.ensureTenant({ name: 'Acme Corp', slug: 'acme' });
await tenant.migrate('acme');

const pool = await adapter.switchTo(acme);
const connection = await pool.getConnection(); // one connection for the whole transaction
try {
  await connection.beginTransaction();
  await connection.query('INSERT INTO invoices VALUES (1, 100)');
  await connection.query('INSERT INTO invoices VALUES (1, 200)'); // same id: fails
  await connection.commit();
} catch (err) {
  await connection.rollback();
  console.log('undone:', err.code);
} finally {
  connection.release(); // give the connection back
}
const [rows] = await pool.query('SELECT COUNT(*) AS n FROM invoices');
console.log(rows[0].n);
await tenant.close();
// Output:
// undone: ER_DUP_ENTRY
// 0
```

**What happened here?** The second insert failed, so the first one was undone too.

### Common Mistakes

- Using `pool.query('START TRANSACTION')`. Each `pool.query()` can use another connection. Use `getConnection()`.
- Forgetting `connection.release()`. After some requests, the pool is empty and the app hangs.
- Calling `tenant.db()` inside and expecting it to join your transaction. It does not.

### Advanced notes

One `tenant.db().update()` call is a transaction by itself.

## Connections and cleanup

**Simple explanation:** A pool is a group of open connections that are used again. Opening a connection is slow, so pools keep them.

| Pool | When it is created |
|---|---|
| Main pool | With the adapter. Used for the tenant list and `tenantId` tenants. |
| One pool per `database` tenant | On first use |

```js
import { createTenant } from '@node-tenant/tenant-core';
import { createMysqlAdapter } from '@node-tenant/tenant-mysql';

const tenant = createTenant({ adapter: createMysqlAdapter({ connection: 'mysql://user:pass@localhost:3306/myapp' }) });

process.once('SIGTERM', async () => {
  await tenant.close(); // closes all pools
  process.exit(0);
});
```

**What happened here?** When the server stops, all connections are given back.

Each pool opens up to 10 connections, the default of `mysql2`. Change it in the connection string: `mysql://user:pass@localhost:3306/myapp?connectionLimit=5`. It applies to every pool.

### Common Mistakes

- Closing the pool from `switchTo()` yourself. The adapter still uses it. Call `tenant.close()`.
- Forgetting `tenant.close()` in scripts. The script does not end.

### Advanced notes

Pools of tenants stay open until `tenant.close()`, or until the tenant is deleted. With 50 `database` tenants, plan for up to 510 connections.

## Background jobs, queues and cache

**Simple explanation:** A worker has no request. Tell it which tenant to use.

```js
import { createTenant, tenantCacheKey } from '@node-tenant/tenant-core';
import { createMysqlAdapter } from '@node-tenant/tenant-mysql';

const tenant = createTenant({ adapter: createMysqlAdapter({ connection: 'mysql://user:pass@localhost:3306/myapp' }) });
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

**Simple explanation:** This is the older way, with `createMySQLDatabaseAdapter`. Every method validates the tenant slug (`^[a-z0-9_]+$`) before any SQL. New apps should use `createMysqlAdapter()`.

<!-- run-only -->
```js
import mysql from 'mysql2/promise';
import { createTenant } from '@node-tenant/tenant-core';
import { createMysqlAdapter, createMySQLDatabaseAdapter } from '@node-tenant/tenant-mysql';

const adminPool = mysql.createPool('mysql://user:pass@localhost:3306/myapp');
const databases = createMySQLDatabaseAdapter({ adminPool });
const { storage, close } = createMysqlAdapter({ connection: 'mysql://user:pass@localhost:3306/myapp' });

const tenant = createTenant({ strategy: 'database', storage, database: databases });
const acme = await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' }); // CREATE DATABASE tenant_acme

const [rows] = await adminPool.query("SHOW DATABASES LIKE 'tenant_%'");
console.log(rows.length);
await close();
await adminPool.end();
// Output: 1
```

**What happened here?** Creating Acme created the database `tenant_acme`. You close the pool yourself.

> `switchTenant()`, `migrateTenant()` and `seedTenant()` of this old function need version 0.2.2 or newer. With an older version, you see `This command is not supported in the prepared statement protocol yet`. Then update, or use `switchTo()` and `migrate()` of `createMysqlAdapter()`.

Without `getTenantPool`, `release()` closes a tenant connection. So the admin pool never reuses a connection that points at a tenant.

### Common Mistakes

- Expecting `tenant.db()` or `tenant.migrate()` here. They need `createMysqlAdapter()`.
- Mixing old and new functions for the same tenants. Their rules for names and migrations differ.

### Advanced notes

The old `migrateTenant(tenant, folder)` does not remember which files ran. Every call runs all files again.
