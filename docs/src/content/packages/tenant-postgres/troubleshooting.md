# Troubleshooting, FAQ and upgrading


## Common errors

**Simple explanation:** Find your message, then try the fix.

| Message | Why | Fix |
|---|---|---|
| `createPostgresAdapter() needs { connection` | No connection string | Set `DATABASE_URL` and pass it. |
| `connect ECONNREFUSED 127.0.0.1:5432` | PostgreSQL is not running, or another port | Start it. Check the port. |
| `database "myapp" does not exist` | The first database is missing | `createdb myapp` |
| `password authentication failed` | Wrong user or password | Check them. Encode special characters. |
| `relation "invoices" does not exist` | The tenant is not migrated | `await tenant.migrate(slug)` |
| `permission denied to create database` | The user has no `CREATEDB` right | Give the right, or use `'schema'`. |
| `sorry, too many clients already` | Too many pools | Fewer `database` tenants per server, or `'schema'`. |
| `migrate() needs a folder` | No `migrationsFolder` | Set it in the adapter options. |
| `Unsafe dbPrefix` | Capital letters or dashes | Use `a-z`, `0-9`, `_`. |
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
npm install @node-tenant/tenant-core@latest @node-tenant/tenant-postgres@latest
npm ls @node-tenant/tenant-core
```

| Version | What changed |
|---|---|
| 0.2.2 | Your app keeps running when the PostgreSQL server restarts or fails over. Each migration file runs once with several servers. A `schema` or `database` tenant can never use the main schema or database. An existing schema needs no `CREATE` right. **Security update** for the old `createPostgresDatabaseAdapter()`: the shared pool stays on the main schema when you use `switchTenant()`, `migrateTenant()` and `seedTenant()`. For `database` tenants, these functions need `getTenantPool`. Without it, versions up to 0.2.1 used the main database: check it for tenant tables. |
| 0.2.1 | Deleting a `database` tenant waits until all its connections are closed. |
| 0.2.0 | `createPostgresAdapter()` is new. The old `createPostgresDatabaseAdapter()` checks slugs before every statement. |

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
- TODO: [minimum PostgreSQL server version]
