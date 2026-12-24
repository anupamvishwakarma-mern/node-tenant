# @node-tenant/tenant-mysql

> MySQL adapter for `@node-tenant/tenant`: tenantId and database strategies, plus migrations.

```bash
npm install @node-tenant/tenant-core @node-tenant/tenant-mysql mysql2
```

## Setup

```js
// tenant.js — your whole multi-tenant setup
import { createTenant } from '@node-tenant/tenant-core';
import { createMysqlAdapter } from '@node-tenant/tenant-mysql';

export const tenant = createTenant({
  strategy: 'tenantId',
  resolver: 'subdomain',
  adapter: createMysqlAdapter({ connection: process.env.DATABASE_URL ?? 'mysql://localhost:3306/myapp' }),
});
```

**What happened here?** Only the import line and the adapter line are specific to MySQL. The rest of your app uses `tenant.db('users')` and never changes. See [Switching Databases](../../README.md#database-support).

## What MySQL supports

```js
import { createMysqlAdapter } from '@node-tenant/tenant-mysql';

const adapter = createMysqlAdapter({ connection: 'mysql://user:pass@localhost:3306/myapp' });
console.log(adapter.displayName, adapter.capabilities);
await adapter.close();
// Output: MySQL { tenantId: true, schema: false, database: true, migrations: true }
```

**What happened here?** MySQL supports tenantId and one database per tenant. It has no separate schemas.

## No 'schema' strategy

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


## Options

| Option | Default | Meaning |
|---|---|---|
| `connection` | — | Connection string. Required. |
| `dbPrefix` | `'tenant_'` | Prefix for per-tenant schemas / databases: `tenant_acme`. |
| `migrationsFolder` | — | Folder with `.sql` migration files. |

## Advanced: manual wiring

The older `createMySQLDatabaseAdapter` still works. Every method validates the tenant slug (`^[a-z0-9_]+$`) before any SQL.

## License

MIT
