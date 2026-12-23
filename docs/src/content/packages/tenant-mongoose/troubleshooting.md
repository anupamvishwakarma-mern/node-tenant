# Troubleshooting, FAQ and upgrading


## Common errors

**Simple explanation:** Find your message, then try the fix.

| Message | Why | Fix |
|---|---|---|
| `find() ran without a tenant context` | No tenant | Put the route after `tenant.middleware()`, or use `runAsTenant()`. |
| `Refusing to write tenantId=...` | Data of another tenant | Remove `tenantId` from your data. |
| `Refusing a filter on another tenantId` | The filter has the id of another tenant, `null`, or a condition such as `$ne` | Remove `tenantId` from the filter. For another tenant, use `tenant.runAsTenant(id, fn)`. For all tenants, use an admin model with `strict: false`, outside a tenant. |
| `Refusing $project in an update pipeline` | It would remove the tenant field | Use `$unset` for the fields to remove. |
| `Refusing $replaceRoot in an update pipeline` | It could change the tenant of the document | Use `replaceOne()`, or `$set` the fields. |
| `estimatedDocumentCount() is not tenant-scoped` | It counts all tenants | Use `countDocuments()`. |
| `Operation ... buffering timed out` | Mongoose is not connected | Call `mongoose.connect()` and check MongoDB. |
| `E11000 duplicate key error` | A unique index | Is it unique per tenant? See [Models](guides.md#models-and-schemas). |
| `$geoNear was not the first stage` | The plugin adds `$match` first | See [Aggregations](guides.md#aggregations). |
| The list is empty | Old data without `tenantId`, or another tenant | See the FAQ. |

See the real queries:

```js
import mongoose from 'mongoose';

mongoose.set('debug', true); // prints every query with its tenantId
```

**What happened here?** Look for `tenantId` in each printed line. Remove this in production.

### Common Mistakes

- Turning on `strict: false` to remove the first error.

### Advanced notes

Two copies of `tenant-core` also give the first error. Check with `npm ls @node-tenant/tenant-core`.

## FAQ

**Simple explanation:** Short answers to common questions.

**How do I add this to an app with old data?** Create the first tenant and give it the old documents:

```js
import mongoose from 'mongoose';
import { createTenant } from '@node-tenant/tenant-core';
import { tenantIdPlugin } from '@node-tenant/tenant-mongoose';
import { mongooseStorage } from '@node-tenant/tenant-storage-mongodb';

await mongoose.connect('mongodb://127.0.0.1:27017/my_tenant_app');
await mongoose.connection.collection('users').insertOne({ name: 'Rahul' }); // an old document

const userSchema = new mongoose.Schema({ name: String });
userSchema.plugin(tenantIdPlugin);
const User = mongoose.model('User', userSchema);
const tenant = createTenant({ storage: mongooseStorage() });
const acme = await tenant.ensureTenant({ name: 'Acme Corp', slug: 'acme' });

// The raw collection is not filtered: here that is what we want
await User.collection.updateMany({ tenantId: { $exists: false } }, { $set: { tenantId: acme.id } });

console.log(await tenant.runAsTenant('acme', () => User.countDocuments()));
await mongoose.disconnect();
// Output: 1
```

**What happened here?** Rahul now belongs to Acme. Make a backup before you do this.

**How can an admin see all tenants?** Loop over `tenant.listTenants()` with `runAsTenant()`. Or make a second model with `strict: false`, for admin code only.

**Do I need `tenant-mongodb`?** Only for `tenant.db()` or one database per tenant.

### Common Mistakes

- Giving all old documents to one tenant when they belong to several.

### Advanced notes

`tenantId` is saved as a string, not as an `ObjectId`.

## Upgrading

**Simple explanation:** Update all `@node-tenant` packages at the same time. They must use the same `tenant-core`.

```bash
npm install @node-tenant/tenant-core@latest @node-tenant/tenant-mongoose@latest
npm ls @node-tenant/tenant-core
```

| Version | What changed |
|---|---|
| 0.3.0 | **Security update** for 0.2.1 and older. A document always stays in its tenant: `save()` also checks the tenant in the database, `save({ validateBeforeSave: false })` sets `tenantId`, and updates that could change it (`$rename` to `tenantId`, `$replaceRoot`, a `$project` list) are refused. A filter with another `tenantId` throws. Older versions ran it for the current tenant, so remove `tenantId` from your filters. |
| 0.2.0 | `tenantIdPlugin` is new. `createConnectionPool()` works in ES modules. |

**To get 0.3.0**, run `npm install @node-tenant/tenant-mongoose@latest`. `npm update` does not install it, because `^0.2.1` does not accept `0.3.0`. Run your tests after the update: a filter on another tenant throws.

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
