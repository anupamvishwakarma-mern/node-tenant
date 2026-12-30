# Troubleshooting, FAQ and upgrading


## Common errors

**Simple explanation:** Find your message, then try the fix.

| Message | Why | Fix |
|---|---|---|
| `createSqlServerAdapter() needs { connection` | No connection string | Set `DATABASE_URL` and pass it. |
| `Failed to connect to localhost:1433` | SQL Server is not running, or TCP is off | Start it. Turn on TCP/IP. |
| `Login failed for user` | Wrong password, or the database is missing | Check both. |
| `self-signed certificate` | A local server with its own certificate | Add `?trustServerCertificate=true` in development. |
| `Incorrect syntax near 'GO'` | `GO` in a migration file | Split the file. |
| `Invalid object name 'invoices'` | Not migrated, or no schema name | Run `tenant.migrate(slug)`. Write `[tenant_acme].[invoices]`. |
| `connection must look like mssql://` | Another kind of string | Use the [URL form](configuration.md#connection-string). |
| `migrate() needs a folder` | No `migrationsFolder` | Set it in the adapter options. |
| `Unsafe dbPrefix` | Capital letters or dashes | Use `a-z`, `0-9`, `_`. |
| `already exists and was not made for this tenant` | A schema / database without an owner mark (0.2.4+) | Use another slug or `dbPrefix`, or `adoptExisting: true` if it is this tenant's. |
| `belongs to another tenant` | Another app or tenant made it (0.2.4+) | Use another slug or `dbPrefix`. |
| `"tenants" is reserved for the tenant list` | You used a reserved name | Pick another name. |

See which files ran:

```sql
SELECT name, applied_at FROM _tenant_migrations;
```

**What happened here?** Every finished file has a row. Run it in the tenant's schema or database, or in `myapp` for `tenantId`.

### Common Mistakes

- Looking for `users` in `myapp` while the tenant uses `schema` and `database`.

### Advanced notes

The strategy of each tenant is in the `strategy` column of `tenants`.

## FAQ

**Simple explanation:** Short answers to common questions.

**Do I need a storage package?** No.

**Can I use my existing tables?** Yes, with [your own SQL](guides.md#your-own-tables-and-sql). `tenant.db()` cannot read them.

**Can I use an ORM?** For Prisma, use [tenant-prisma](/docs/tenant-prisma). For others, give the pool from `switchTo()` to your tool, if it accepts one. With `tenantId`, filter yourself.

**Can some tenants have their own database, and others share?** Yes. Set `strategy` per tenant:

```js
import { tenant } from './tenant.js';

await tenant.addTenant({ name: 'Big Customer', slug: 'big', strategy: 'database' });
```

**Can I move a tenant to another strategy?** Not automatically. Copy the data yourself.

### Common Mistakes

- Changing the `strategy` column by hand. The data does not move with it.

### Advanced notes

`tenant.db()` finds the right place for each tenant by itself.

## Upgrading

**Simple explanation:** Update all `@node-tenant` packages at the same time. They must use the same `tenant-core`.

```bash
npm install @node-tenant/tenant-core@latest @node-tenant/tenant-sqlserver@latest
npm ls @node-tenant/tenant-core
```

| Version | What changed |
|---|---|
| 0.2.2 | Tested on SQL Server 2022. Each migration file runs once with several servers, and two servers can create the same tenant database together. Migrations, and creating or deleting a tenant database, have no time limit. A `schema` or `database` tenant can never use the main schema or database. `limit: 0` returns nothing. **Security update** for the old `createSQLServerDatabaseAdapter()`: see below. |
| 0.2.0 | `createSqlServerAdapter()` is new. The old `createSQLServerDatabaseAdapter()` checks slugs before every statement. |

**If you use the old `createSQLServerDatabaseAdapter()`**, check this before you update to 0.2.2:

| What is better | What to do |
|---|---|
| `database` tenants without `getTenantPool` use their own database, `tenant_<slug>` | Versions up to 0.2.1 used the main database. Check it for tenant tables, and move them first. |
| `migrateTenant()` works for `schema` tenants | Nothing |
| `deleteTenantDatabase()` removes a schema that has tables, **with its data** | Make a backup first if you need the data |

Slug rules and other changes in the core: [tenant-core: Upgrading](../tenant-core/troubleshooting.md#upgrading). Full history: [Changelog](/docs/changelog).

### Common Mistakes

- Updating only one package. You can end up with two copies of `tenant-core`, and the tenant gets lost between them.

### Advanced notes

In `0.x` versions, a minor update can change behaviour. Read the changelog before you update.

## Missing info / TODO list

- TODO: [minimum Node.js version for this package — `package.json` has no `engines` field]
- TODO: [status: stable or beta]
- TODO: [support email or link]
- TODO: [contributing guide — the repository has no `CONTRIBUTING.md`]
- TODO: [benchmark numbers]
- TODO: [public docs address]
- TODO: [minimum SQL Server server version]
