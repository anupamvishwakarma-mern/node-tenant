# @node-tenant/tenant-postgres

> PostgreSQL adapter for `@node-tenant/tenant`: tenantId, schema and database strategies, plus migrations.

```bash
npm install @node-tenant/tenant-core @node-tenant/tenant-postgres pg
```

## Setup

```js
// tenant.js — your whole multi-tenant setup
import { createTenant } from '@node-tenant/tenant-core';
import { createPostgresAdapter } from '@node-tenant/tenant-postgres';

export const tenant = createTenant({
  strategy: 'tenantId',
  resolver: 'subdomain',
  adapter: createPostgresAdapter({ connection: process.env.DATABASE_URL ?? 'postgres://localhost:5432/myapp' }),
});
```

**What happened here?** Only the import line and the adapter line are specific to PostgreSQL. The rest of your app uses `tenant.db('users')` and never changes. See [Switching Databases](../../README.md#database-support).

## What PostgreSQL supports

```js
import { createPostgresAdapter } from '@node-tenant/tenant-postgres';

const adapter = createPostgresAdapter({ connection: 'postgres://user:pass@localhost:5432/myapp' });
console.log(adapter.displayName, adapter.capabilities);
await adapter.close();
// Output: PostgreSQL { tenantId: true, schema: true, database: true, migrations: true }
```

**What happened here?** PostgreSQL supports all three strategies. Schema tenants get their own schema (`tenant_acme`); database tenants get their own database.

## Migrations

Put `.sql` files in a folder. They run in name order, once per tenant (tracked in `_tenant_migrations`).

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


## Options

| Option | Default | Meaning |
|---|---|---|
| `connection` | — | Connection string. Required. |
| `dbPrefix` | `'tenant_'` | Prefix for per-tenant schemas / databases: `tenant_acme`. |
| `migrationsFolder` | — | Folder with `.sql` migration files. |

## Advanced: manual wiring

The older `createPostgresDatabaseAdapter` still works. Every method validates the tenant slug (`^[a-z0-9_]+$`) before any SQL.

## License

MIT
