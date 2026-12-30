# Production: security, testing, performance


## Security and data isolation

**Simple explanation:** Finding the tenant is not the same as checking the user. The library knows "this is Acme". Your app must check "this user belongs to Acme".

```js
import { tenant } from './tenant.js';

// Add this AFTER your login middleware and AFTER tenant.middleware()
app.use((req, res, next) => {
  if (req.user?.tenantId !== tenant.currentOrThrow().id) {
    return res.status(403).json({ error: 'You do not belong to this company' });
  }
  next();
});
```

**What happened here?** Rahul from Acme opens `globex.myapp.com`. The tenant is Globex, the user is from Acme, so the app says no.

Checklist:

- [ ] Check that the signed-in user belongs to the current tenant.
- [ ] Set `resolver` yourself. The default `'header'` trusts a header that any client can send.
- [ ] Use the header resolver only behind your own gateway, which must overwrite the header.
- [ ] Verify JWTs before your resolver reads them.
- [ ] Protect routes that create, change or delete tenants.
- [ ] Put the tenant in every cache key with `tenantCacheKey()`.
- [ ] Take a backup before `deleteTenant()`. It can [drop a database](concepts.md#tenant-lifecycle).
- [ ] Keep `orgAccess.secret` out of your code.

What the library does for you:

- It checks every slug before it becomes a database name.
- `tenant.db()` throws without a tenant. It never returns everyone's data.
- `tenant.db()` refuses `tenantId` as a field name, so nobody can write into another tenant.
- Suspended and inactive tenants get 403.

### Common Mistakes

- Thinking the subdomain proves who the user is. Anyone can type an address.
- Running raw queries with a native connection and forgetting the tenant filter.
- Putting secrets in a tenant's `config`. It is copied into the context, and `res.json(tenant.current())` would show it.

### Advanced notes

- Audit logs record `tenant.created`, `resource.shared` and organization actions. Updating or deleting a tenant writes no audit log. Listen to `tenant.updated` and `tenant.deleted` if you need one.
- Every invalid switch token writes one audit row. Rate-limit your admin routes.
- For strict separation rules, the `database` strategy gives each tenant its own database. Access rights still depend on your database user.

**Deleting a tenant**

- `deleteTenant(id)` of a `schema` or `database` tenant drops that schema / database, also without `deleteData`.
- With `deleteData: true` the tenant is set `inactive` first. The adapter deletes its rows once more after the record is gone, but a request that runs very long can still write later.
- If deleting fails, the tenant stays `inactive`. Call `deleteTenant()` again.

## Testing guide

**Simple explanation:** Test one thing above all: tenant A never sees the data of tenant B. The memory adapter makes this fast, with no database.

```bash
npm install -D vitest
```

```js
// isolation.test.js
import { expect, it } from 'vitest';
import { createTenant } from '@node-tenant/tenant-core';
import { createMemoryAdapter } from '@node-tenant/tenant-core/testing';

it('keeps tenants apart', async () => {
  const tenant = createTenant({ adapter: createMemoryAdapter() });
  await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' });
  await tenant.addTenant({ name: 'Globex Inc', slug: 'globex' });

  await tenant.runAsTenant('acme', () => tenant.db('users').insert({ name: 'Rahul' }));

  expect(await tenant.runAsTenant('globex', () => tenant.db('users').find())).toEqual([]);
  await expect(tenant.db('users').find()).rejects.toThrow('No tenant context active');
});
```

```bash
npx vitest run
```

**What happened here?** Globex sees nothing. A query without a tenant fails.

### Common Mistakes

- Testing with one tenant only. Leaks need two.
- Sharing one adapter between tests. Create a new one in each test.

### Advanced notes

- Use `createMemoryAdapter({ capabilities: { schema: false } })` to act like a database without schemas.
- The memory adapter runs no SQL files. Test migrations on a real database.
- To test your own adapter, see [Write a custom storage or adapter](guides.md#write-a-custom-storage-or-adapter).

## Performance and limits

**Simple explanation:** Each request looks up the tenant in your database. The library has no cache for this. A short cache can help a busy app.

```js
import { createTenant } from '@node-tenant/tenant-core';
import { createMemoryAdapter } from '@node-tenant/tenant-core/testing';

function withCache(storage, ttlMs) {
  const cache = new Map();
  const cached = async (key, load) => {
    const hit = cache.get(key);
    if (hit && hit.until > Date.now()) return hit.value;
    const value = await load();
    if (value) cache.set(key, { value, until: Date.now() + ttlMs });
    return value;
  };
  const clearAfter = async (work) => {
    const result = await work;
    cache.clear();
    return result;
  };
  return {
    ...storage,
    getTenant: (id) => cached(`id:${id}`, () => storage.getTenant(id)),
    getTenantBySlug: (slug) => cached(`slug:${slug}`, () => storage.getTenantBySlug(slug)),
    updateTenant: (id, data) => clearAfter(storage.updateTenant(id, data)),
    deleteTenant: (id) => clearAfter(storage.deleteTenant(id)),
  };
}

const adapter = createMemoryAdapter();
let reads = 0;
const counting = {
  ...adapter.storage,
  getTenantBySlug: (slug) => {
    reads++;
    return adapter.storage.getTenantBySlug(slug);
  },
};
const tenant = createTenant({ adapter, storage: withCache(counting, 5_000), resolver: 'subdomain' });
await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' });

reads = 0;
await tenant.resolver({ hostname: 'acme.myapp.com' });
await tenant.resolver({ hostname: 'acme.myapp.com' });
console.log(reads);
// Output: 1
```

**What happened here?** Two requests needed one read. With several servers, a paused tenant can keep working on the others until the cache time ends. Keep it short.

| Limit | Value |
|---|---|
| Slug | 1–50 characters: `a-z`, `0-9`, `_` |
| Collection name in `tenant.db()` | 1–63 characters: `a-z`, `0-9`, `_`, starting with a letter |
| Filters in `tenant.db()` | Equality only. No ranges, no `$in`, no joins, no nested fields. |
| Sorting in `tenant.db()` | One field |
| Paging in `tenant.db()` | `limit` only, no offset |
| Transactions in `tenant.db()` | Not available |

For anything more, use the native connection or an ORM:

```js
import { tenant } from './tenant.js';

const acme = await tenant.getTenant('acme');
const connection = await tenant.adapter?.switchTo(acme); // a pool or Db, depends on your adapter
```

**What happened here?** You got the native connection. With the `tenantId` strategy it is **shared**, so add the tenant filter to every query yourself.

TODO: [benchmark numbers — the repository has none]

### Common Mistakes

- Caching tenants for a long time. Paused tenants keep their access until the cache ends.
- Loading a big collection with `find()` and no `limit`.

### Advanced notes

- Storage reads per request: subdomain and path use 2, domain uses 2, header uses 2 with an id and 3 with a slug. A resolver that reads the id from a JWT needs only 1.
- `getOrganizationBySlug()` loads all organizations and searches them in memory.
- Call `tenant.close()` when your app stops, so the adapter closes its connections.
