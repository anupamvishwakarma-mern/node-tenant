# @node-tenant/tenant-sqlserver

> SQL Server adapter for `@node-tenant/tenant`: tenantId, schema and database strategies, plus migrations.

```bash
npm install @node-tenant/tenant-core @node-tenant/tenant-sqlserver mssql
```

## Setup

```js
// tenant.js — yahi aapka poora multi-tenant setup hai
import { createTenant } from '@node-tenant/tenant-core';
import { createSqlServerAdapter } from '@node-tenant/tenant-sqlserver';

export const tenant = createTenant({
  strategy: 'tenantId',
  resolver: 'subdomain',
  adapter: createSqlServerAdapter({ connection: process.env.DATABASE_URL ?? 'mssql://localhost:1433/myapp?encrypt=false' }),
});
```

**Yahan kya hua?** Only the import line and the adapter line are specific to SQL Server. The rest of your app uses `tenant.db('users')` and never changes. See [Switching Databases](../../README.md#database-support).

## What SQL Server supports

```js
import { createSqlServerAdapter } from '@node-tenant/tenant-sqlserver';

const adapter = createSqlServerAdapter({ connection: 'mssql://user:pass@localhost:1433/myapp?encrypt=false' });
console.log(adapter.displayName, adapter.capabilities);
await adapter.close();
// Output: SQL Server { tenantId: true, schema: true, database: true, migrations: true }
```

**Yahan kya hua?** SQL Server supports all three strategies. Migration files must not contain `GO` separators.


## Options

| Option | Default | Meaning |
|---|---|---|
| `connection` | — | Connection string. Required. |
| `dbPrefix` | `'tenant_'` | Prefix for per-tenant schemas / databases: `tenant_acme`. |
| `migrationsFolder` | — | Folder with `.sql` migration files. |

## Advanced: manual wiring

The older `createSQLServerDatabaseAdapter` still works. Every method validates the tenant slug (`^[a-z0-9_]+$`) before any SQL.

## License

MIT
