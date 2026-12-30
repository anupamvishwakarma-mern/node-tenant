# Troubleshooting, FAQ and upgrading


## Common errors

**Simple explanation:** Find your message, then try the fix.

| Message | Why | Fix |
|---|---|---|
| `mongooseStorage() needs mongoose` | Mongoose is not installed | `npm install mongoose` |
| `Mongoose is not connected` | No `mongoose.connect()` | Connect when your app starts. |
| `Tenant slug "x" already exists` | The slug is used | Use another one, or `ensureTenant()`. |
| `Domain "x" already exists` | A tenant has this domain | Delete the old domain record first. |
| Warning `NODE_TENANT_INDEX` | Old data has duplicates | Fix the data, then call `ensureIndexes()`. |
| `Cannot destructure property '_id' of 'doc'` | You updated a tenant that does not exist | Check it first with `getTenant()`. |

Check the connection:

```js
import mongoose from 'mongoose';

console.log(mongoose.connection.readyState); // 1 = connected
// Output: 0
```

**What happened here?** `0` means that nobody called `mongoose.connect()` yet.

### Common Mistakes

- Looking for tenants in the wrong database. The database name in your URI decides.

### Advanced notes

Find duplicate slugs in `mongosh`:

```js
// no-check
db.tenants.aggregate([{ $group: { _id: '$slug', n: { $sum: 1 } } }, { $match: { n: { $gt: 1 } } }]);
```

## FAQ

**Simple explanation:** Short answers to common questions.

**Do I need this package with `tenant-mongodb`?** No. `createMongoAdapter()` has it inside.

**Can I change the collection names?** No. Use another database.

**Can I add my own fields to a tenant?** Yes, in `metadata` or `config`:

```js
import { tenant } from './tenant.js';

await tenant.addTenant({ name: 'Acme Corp', slug: 'acme', metadata: { country: 'IN' } });
```

### Common Mistakes

- Editing `tenants` by hand and changing `id`. Your data points to it.

### Advanced notes

`id` is a random UUID. It is also saved as `_id`.

## Upgrading

**Simple explanation:** Update all `@node-tenant` packages at the same time. They must use the same `tenant-core`.

```bash
npm install @node-tenant/tenant-core@latest @node-tenant/tenant-storage-mongodb@latest
npm ls @node-tenant/tenant-core
```

| Version | What changed |
|---|---|
| 0.2.4 | Security: ids and filter values must be text. New unique index on `id`. No new tenants until the unique slug index exists. |
| 0.2.2 | Deleting a tenant removes its domains, shares and relationships. Domains are saved in lower case. |
| 0.2.1 | `detachTenant()` really removes `organizationId`. New unique index on organization slugs. |

Before 0.2.1, check your data for duplicate organization slugs. The new index can't be built with doubles.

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
- TODO: [minimum MongoDB server version]
