# Production: security, testing, performance


## Security and data isolation

**Simple explanation:** The plugin protects every normal query. Know the few places it can't reach.

| Not filtered | What to do |
|---|---|
| `Model.collection.*` | Avoid it, or add `tenantId` yourself |
| `$lookup`, `$unionWith`, `$graphLookup`, `$merge`, `$out` | Add a [tenant filter](guides.md#aggregations) |
| `Model.watch()` | Filter by `tenantId` yourself |
| `save({ validateBeforeSave: false })` before 0.3.0 | Use 0.3.0 or newer |
| Models without the plugin | Check each one |

Find models without the plugin:

```js
import mongoose from 'mongoose';
import { tenantIdPlugin } from '@node-tenant/tenant-mongoose';

const orderSchema = new mongoose.Schema({ total: Number });
orderSchema.plugin(tenantIdPlugin);
mongoose.model('Order', orderSchema);
mongoose.model('Country', new mongoose.Schema({ code: String }));

const shared = mongoose.modelNames().filter((name) => !mongoose.model(name).schema.path('tenantId'));
console.log(shared);
// Output: [ 'Country' ]
```

**What happened here?** Only `Country` is shared. Put this check in a test, with your list of allowed names.

### Common Mistakes

- Passing `req.body` straight into a filter. It can contain `{ $ne: null }`. Check types first.
- Trusting the tenant from the address alone. Check that the user belongs to it.

### Advanced notes

More: [tenant-core: Security](../tenant-core/production.md#security-and-data-isolation).

## Testing guide

**Simple explanation:** Write as one tenant, read as another. The answer must be empty.

```js
// isolation.test.js
import { afterAll, beforeAll, expect, it } from 'vitest';
import mongoose from 'mongoose';
import { createTenant } from '@node-tenant/tenant-core';
import { tenantIdPlugin } from '@node-tenant/tenant-mongoose';
import { mongooseStorage } from '@node-tenant/tenant-storage-mongodb';

const noteSchema = new mongoose.Schema({ text: String });
noteSchema.plugin(tenantIdPlugin);
const Note = mongoose.model('Note', noteSchema);
const tenant = createTenant({ storage: mongooseStorage() });

beforeAll(async () => {
  await mongoose.connect(`mongodb://127.0.0.1:27017/test_${Date.now()}`);
  await tenant.addTenant({ name: 'Acme', slug: 'acme' });
  await tenant.addTenant({ name: 'Globex', slug: 'globex' });
});
afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

it('keeps tenants apart', async () => {
  await tenant.runAsTenant('acme', () => Note.create({ text: 'secret' }));
  expect(await tenant.runAsTenant('globex', () => Note.countDocuments())).toBe(0);
});

it('refuses queries without a tenant', async () => {
  await expect(Note.find()).rejects.toThrow('without a tenant context');
});
```

```bash
npx vitest run
```

**What happened here?** The test uses a new database and drops it at the end.

### Common Mistakes

- Using your development database. `dropDatabase()` deletes everything in it.

### Advanced notes

Mongoose keeps models globally. Two test files in one process can't register the same name twice.

## Performance and limits

**Simple explanation:** Every query now has `tenantId` in its filter. Put it first in your indexes.

```js
import mongoose from 'mongoose';
import { tenantIdPlugin } from '@node-tenant/tenant-mongoose';

const orderSchema = new mongoose.Schema({ status: String, createdAt: Date });
orderSchema.plugin(tenantIdPlugin, { index: false }); // the index below already starts with tenantId
orderSchema.index({ tenantId: 1, status: 1, createdAt: -1 });
console.log(orderSchema.indexes().length);
// Output: 1
```

**What happened here?** One good index replaced the simple one.

| Limit | Value |
|---|---|
| Tenant connections in `createConnectionPool()` | No limit, never closed on their own |
| `$geoNear` as first stage | Not possible with the plugin |

TODO: [benchmark numbers — the repository has none]

### Common Mistakes

- An index on `status` alone. It mixes all tenants.
- One database per tenant for thousands of tenants. Each one has its own connections.

### Advanced notes

Use `.lean()` for lists. The filter works the same way.
