# Troubleshooting, FAQ and upgrading


## Common errors

**Simple explanation:** Find your message, then try the fix.

| Message | Why | Fix |
|---|---|---|
| `Cannot read properties of undefined (reading 'findUnique')` | The tenant models are missing in your schema | Copy them, then run `npx prisma generate`. |
| `@prisma/client did not initialize yet` | The client is not generated | `npx prisma generate` |
| `The table ... does not exist` | The tables are missing | `npx prisma db push` |
| `Tenant slug "x" already exists` | The slug is used | Use another one, or `ensureTenant()`. |
| `Domain "x" already exists` | A tenant has this domain | Delete the old domain record first. |
| `Environment variable not found: DATABASE_URL` | No `.env` | Create it next to `package.json`. |

Check what the database has:

```bash
npx prisma studio
```

**What happened here?** Prisma opens a page in your browser with all tables.

### Common Mistakes

- Two schema files, one with and one without the tenant models.

### Advanced notes

In a monorepo, check that both packages use the same generated client.

## FAQ

**Simple explanation:** Short answers to common questions.

**Do I need `tenant-prisma` too?** Yes, to filter your app data.

**Does it work with MySQL or SQLite?** The repository tests PostgreSQL 16 only. TODO: [status on other databases]

**Does it work with Prisma 7?** Yes. This package works on Prisma 5, 6 and 7. On Prisma 7, your `db.js` and `prisma.config.ts` change. See [Prisma 5, 6 and 7](../tenant-prisma/guides.md#prisma-5-6-and-7). `tenant.js` stays the same.

**Can I keep the list in another database than my data?** Yes. Use a second Prisma schema and client for it:

```js
// no-check
import { createTenant } from '@node-tenant/tenant-core';
import { createPrismaStorage } from '@node-tenant/tenant-storage-prisma';
import { controlPrisma } from './control-db.js'; // your second client

export const tenant = createTenant({ storage: createPrismaStorage(controlPrisma) });
```

### Common Mistakes

- Relations between tables in two databases. SQL does not allow them.

### Advanced notes

A second Prisma client needs its own `output` folder in the `generator` block.

## Upgrading

**Simple explanation:** Update all `@node-tenant` packages at the same time. They must use the same `tenant-core`.

```bash
npm install @node-tenant/tenant-core@latest @node-tenant/tenant-storage-prisma@latest
npm ls @node-tenant/tenant-core
```

| Version | What changed |
|---|---|
| 0.2.2 | Domains are saved and found in lower case. |
| 0.2.0 | Audit logs stay when a tenant is deleted. Clear messages for duplicate slugs and domains. |

From 0.1: copy the new `AuditLog` model from the package's `schema.prisma`, then run a migration. The old one blocked `deleteTenant()`.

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
- TODO: [status on databases other than PostgreSQL]
- TODO: [Prisma 8 support: planned or not?]
