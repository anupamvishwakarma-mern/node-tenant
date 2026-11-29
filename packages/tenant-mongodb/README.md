# @node-tenant/tenant-mongodb

> One MongoDB database per tenant, with the official `mongodb` driver.

[![npm version](https://img.shields.io/npm/v/@node-tenant/tenant-mongodb)](https://www.npmjs.com/package/@node-tenant/tenant-mongodb)

```bash
npm install @node-tenant/tenant-core @node-tenant/tenant-storage-mongodb @node-tenant/tenant-mongodb mongodb
```

**Starting out? You don't need this package.** The [5-Minute Quick Start](../../README.md#5-minute-quick-start) uses one shared database.
Use this package when every tenant needs its **own** database (`tenant_acme`, `tenant_globex`, …).

## Usage

```js
import { MongoClient } from 'mongodb';
import { createTenant } from '@node-tenant/tenant-core';
import { createMongoStorage } from '@node-tenant/tenant-storage-mongodb';
import { createMongoDBDatabaseAdapter } from '@node-tenant/tenant-mongodb';

const client = await new MongoClient('mongodb://127.0.0.1:27017').connect();
const databases = createMongoDBDatabaseAdapter({ client }); // har tenant ka alag DB

const tenant = createTenant({
  strategy: 'database',
  resolver: 'subdomain',
  storage: createMongoStorage(client.db('tenant_control')),
  database: databases,
});

const acme = await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' });
const db = await databases.switchTenant(acme);
console.log(db.databaseName);
// Output: tenant_acme
```

**Yahan kya hua?** Creating Acme prepared its own database. `switchTenant()` returned that database.

## API

`createMongoDBDatabaseAdapter({ client, dbPrefix = 'tenant_' })` returns:

| Method | What it does |
|---|---|
| `createTenantDatabase(tenant)` | Prepares `tenant_<slug>`. Runs when a `database` tenant is created. |
| `deleteTenantDatabase(tenant)` | Drops the database. Runs when the tenant is deleted. |
| `switchTenant(tenant)` | Returns the tenant's `Db`. |
| `seedTenant(tenant, seedFn)` | Calls `seedFn(db)` with the tenant's `Db`. |
| `migrateTenant()` / `migrateAll()` | Do nothing. Use a tool such as `migrate-mongo`. |

The slug is checked (`^[a-z0-9_]+$`, max 50) before it becomes a database name.

## License

MIT
