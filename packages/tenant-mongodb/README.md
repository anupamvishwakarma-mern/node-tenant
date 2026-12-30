# @node-tenant/tenant-mongodb

> MongoDB adapter for `@node-tenant/tenant`: `createMongoAdapter()` — tenantId and database strategies.

[![npm version](https://img.shields.io/npm/v/@node-tenant/tenant-mongodb)](https://www.npmjs.com/package/@node-tenant/tenant-mongodb)

```bash
npm install @node-tenant/tenant-core @node-tenant/tenant-mongodb mongodb
```

> **tenant-mongoose or tenant-mongodb?** This package is the adapter: tenant list, `tenant.db()`, one shared database or one database per tenant. Using Mongoose models? Add `@node-tenant/tenant-mongoose` for them. Many apps use both — see [MongoDB: which package?](../../README.md#mongodb-which-package).

## Setup (recommended)

```js
// tenant.js — your whole multi-tenant setup
import { createTenant } from '@node-tenant/tenant-core';
import { createMongoAdapter } from '@node-tenant/tenant-mongodb';

export const tenant = createTenant({
  strategy: 'tenantId',
  resolver: 'subdomain',
  adapter: createMongoAdapter({ connection: process.env.DATABASE_URL ?? 'mongodb://localhost:27017/myapp' }),
});
```

**What happened here?** One adapter gives you the tenant list, `tenant.db('users')`, and one database per tenant if you want it. See [Database support](../../README.md#database-support).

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

## Advanced: manual wiring


```js
import { MongoClient } from 'mongodb';
import { createTenant } from '@node-tenant/tenant-core';
import { createMongoStorage } from '@node-tenant/tenant-storage-mongodb';
import { createMongoDBDatabaseAdapter } from '@node-tenant/tenant-mongodb';

const client = await new MongoClient('mongodb://127.0.0.1:27017').connect();
const databases = createMongoDBDatabaseAdapter({ client }); // a separate database per tenant

const tenant = createTenant({
  strategy: 'database',
  resolver: 'subdomain',
  storage: createMongoStorage(client.db('tenant-control')),
  database: databases,
});

const acme = await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' });
const db = await databases.switchTenant(acme);
console.log(db.databaseName);
// Output: tenant_acme
```

**What happened here?** Creating Acme prepared its own database. `switchTenant()` returned that database.

The tenant list has its own database, `tenant-control`. The hyphen matters: a tenant's database is `<dbPrefix><slug>`, and a slug can't contain one. **Already using `tenant_control`?** Keep the name (your tenant list is in it), update to `@node-tenant/tenant-mongodb` 0.2.4 or later, and check that no tenant has the slug `control`.

## API

`createMongoDBDatabaseAdapter({ client, dbPrefix = 'tenant_', controlDatabase? })` returns:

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
