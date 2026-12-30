# Guides


## Use it with other packages

**Simple explanation:** `tenant-core` finds the tenant. A second package filters your data. Pick that package by your database.

| Your stack | Install with `tenant-core` | Read |
|---|---|---|
| Express + Mongoose | `tenant-mongoose`, `tenant-storage-mongodb` | [tenant-mongoose](/docs/tenant-mongoose) |
| MongoDB driver | `tenant-mongodb` | [tenant-mongodb](/docs/tenant-mongodb) |
| PostgreSQL | `tenant-postgres` | [tenant-postgres](/docs/tenant-postgres) |
| MySQL | `tenant-mysql` | [tenant-mysql](/docs/tenant-mysql) |
| SQL Server | `tenant-sqlserver` | [tenant-sqlserver](/docs/tenant-sqlserver) |
| Prisma | `tenant-prisma`, `tenant-storage-prisma` | [tenant-prisma](/docs/tenant-prisma) |

Express and Mongoose together:

```js
import express from 'express';
import mongoose from 'mongoose';
import { createTenant } from '@node-tenant/tenant-core';
import { tenantIdPlugin } from '@node-tenant/tenant-mongoose';
import { mongooseStorage } from '@node-tenant/tenant-storage-mongodb';

await mongoose.connect('mongodb://127.0.0.1:27017/my_tenant_app');

const userSchema = new mongoose.Schema({ name: String });
userSchema.plugin(tenantIdPlugin); // filters every query by tenant
const User = mongoose.model('User', userSchema);

const tenant = createTenant({ resolver: 'subdomain', storage: mongooseStorage() });

const app = express();
app.use(tenant.middleware());
app.get('/users', async (req, res) => res.json(await User.find()));
app.listen(3000);
```

**What happened here?** `tenant-core` found the tenant. `tenant-storage-mongodb` kept the tenant list. `tenant-mongoose` filtered `User.find()`.

### Common Mistakes

- Passing a storage as `adapter`. `mongooseStorage()` goes in `storage`. `createMongoAdapter()` goes in `adapter`.
- Calling `tenant.db()` with only a `storage`. It needs an `adapter`.

### Advanced notes

You can pass both. `storage` then keeps the tenant list, and `adapter` handles the data.

## Middleware

**Simple explanation:** Middleware is code that runs before your route. This one finds the tenant or stops the request.

| Situation | Answer |
|---|---|
| Tenant found and active | Your route runs |
| No tenant found | `401 {"error":"Tenant not found"}` |
| Tenant `suspended` or `inactive` | `403 {"error":"Tenant is suspended"}` |
| The resolver or storage throws | `next(err)`: your error handler runs |

Put things in this order:

```js
import express from 'express';
import { tenant } from './tenant.js';

const server = express();
server.use(express.json());                              // 1. body parser
server.get('/health', (req, res) => res.send('ok'));     // 2. routes without a tenant
server.use(tenant.middleware());                         // 3. find the tenant
server.get('/me', (req, res) => res.json(tenant.current())); // 4. tenant routes
server.use((err, req, res, next) => {                    // 5. error handler, last
  console.error(err);
  res.status(500).json({ error: 'Something went wrong' });
});
```

**What happened here?** `/health` works without a tenant. Every route after step 3 has one.

Pages that work with **and** without a tenant use `required: false`. It works with plain `node:http` too:

<!-- run-only -->
```js
import http from 'node:http';
import { createTenant } from '@node-tenant/tenant-core';
import { createMemoryAdapter } from '@node-tenant/tenant-core/testing';

const tenant = createTenant({ resolver: 'header', adapter: createMemoryAdapter() });
await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' });
const middleware = tenant.middleware({ required: false });

const server = http.createServer((req, res) => {
  middleware(req, res, () => res.end(tenant.current()?.slug ?? 'public page'));
});
await new Promise((resolve) => server.listen(0, resolve));
const url = `http://127.0.0.1:${server.address().port}`;

console.log(await (await fetch(url)).text());
console.log(await (await fetch(url, { headers: { 'x-tenant-id': 'acme' } })).text());
server.close();
// Output:
// public page
// acme
```

**What happened here?** The first request has no tenant and still continues. The second one runs as Acme.

### Common Mistakes

- Adding the login middleware after the tenant middleware, when your resolver reads `req.user`.
- Using `required: false` everywhere. Then a route can run without a tenant.

### Advanced notes

- `onNotFound(req, res, next)` replaces the 401 answer. It is not called when `required` is `false`.
- The middleware uses only `res.statusCode`, `res.setHeader()` and `res.end()`. So it works with Connect-style frameworks.
- More Express detail: [tenant-express](/docs/tenant-express).

## Write a custom resolver

**Simple explanation:** A resolver is a function. It gets the request and returns `{ tenantId }`, or `null` for "not found".

```js
import { chainResolvers, createTenant, headerResolver, subdomainResolver } from '@node-tenant/tenant-core';
import { createMemoryAdapter } from '@node-tenant/tenant-core/testing';

const adapter = createMemoryAdapter();

// Reads ?tenant=acme
const queryResolver = async (req) => {
  const slug = new URL(req.url, 'http://localhost').searchParams.get('tenant');
  const found = slug ? await adapter.storage.getTenantBySlug(slug) : null;
  return found ? { tenantId: found.id } : null;
};

const tenant = createTenant({
  adapter,
  resolver: chainResolvers(subdomainResolver(adapter.storage), headerResolver(adapter.storage), queryResolver),
});
const acme = await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' });

const found = await tenant.resolver({ url: '/users?tenant=acme', headers: { host: 'localhost' } });
console.log(found.tenantId === acme.id);
// Output: true
```

**What happened here?** Subdomain and header found nothing. The third resolver read the query string.

### Common Mistakes

- Throwing for "not found". Return `null`. An error becomes a 500, not a 401.
- Putting a weak resolver in the chain. A client can then skip the strong one. Every resolver in the chain must be safe.

### Advanced notes

The middleware loads the tenant again by id and checks its status. Your resolver does not need to.

## Write a custom storage or adapter

**Simple explanation:** Storage keeps the list of tenants. An adapter is storage plus data. Write your own only when no package fits your database.

| Interface | You must write | Use it for |
|---|---|---|
| `StorageAdapter` | Tenants, organizations, domains, relationships, shares, audit logs | The tenant list only |
| `TenantDBAdapter` | The storage above, plus data API, provisioning, migrations and `capabilities` | A new database |
| `SqlDialect` (from `@node-tenant/tenant-core/sql`) | SQL syntax for your database | A new SQL database |

All methods are listed in the [API reference](api.md#interfaces). You can also wrap an existing storage and change one method:

```js
import { createTenant } from '@node-tenant/tenant-core';
import { createMemoryAdapter } from '@node-tenant/tenant-core/testing';

const adapter = createMemoryAdapter();
const storage = {
  ...adapter.storage,
  async createAuditLog(entry) {
    console.log('audit:', entry.action);
    return adapter.storage.createAuditLog(entry);
  },
};

const tenant = createTenant({ adapter, storage });
await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' });
// Output: audit: tenant.created
```

**What happened here?** `storage` wins over the storage inside `adapter`. Our version prints each audit entry, then saves it.

Test your own adapter with the shared test suite. Every node-tenant database package runs the same one:

```js
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createMemoryAdapter, defineAdapterContractTests } from '@node-tenant/tenant-core/testing';

defineAdapterContractTests(
  { describe, it, expect, beforeAll, afterAll },
  { name: 'my-adapter', createAdapter: () => createMemoryAdapter() }, // use your adapter here
);
```

**What happened here?** The suite checks tenants, isolation, strategies and deletion on your adapter.

### Common Mistakes

- Setting a capability to `true` without support. Startup then passes and queries fail later.
- Ignoring `organizationId: null` in `updateTenant()`. It must clear the field.
- Allowing duplicate slugs. Add a unique index. A check in code is not enough when two requests arrive together.

### Advanced notes

- Spreading with `{ ...storage }` copies own properties only. It does not work for a class instance with prototype methods.
- For SQL, `createSqlAdapter(dialect, options)` gives you storage, data API and migrations.
- For storage only, use `defineOrganizationContractTests()`. It checks the organization rules.

## Events and plugins

**Simple explanation:** An event says "this happened". You listen and react, for example with a welcome email. A plugin groups several reactions.

```js
import { createTenant } from '@node-tenant/tenant-core';
import { createMemoryAdapter } from '@node-tenant/tenant-core/testing';

const tenant = createTenant({ adapter: createMemoryAdapter() });

tenant.manager.on('tenant.created', async (created) => console.log('event:', created.slug));
tenant.manager.use({
  name: 'welcome',
  onTenantCreate: async (created) => console.log('plugin:', created.slug),
});

await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' });
// Output:
// plugin: acme
// event: acme
```

**What happened here?** The plugin ran first, then the event listener.

| | Plugin hook | Event listener |
|---|---|---|
| The library waits for it | Yes | No |
| An async error | Makes the call fail | Is printed to the console |

You can also build a `TenantManager` yourself:

```ts
import { TenantManager, type StorageAdapter } from '@node-tenant/tenant-core';

declare const storage: StorageAdapter;
const manager = new TenantManager({ storage });

manager.on('tenant.created', (t) => console.log('new tenant:', t.slug));
await manager.createTenant({ name: 'Acme Corp', slug: 'acme', strategy: 'tenantId', status: 'active', config: {} });
// Output: new tenant: acme
```

**What happened here?** You listened to the `tenant.created` event. It fired when Acme was created.

### Common Mistakes

- Throwing inside a **non-async** listener. The error reaches the caller: `addTenant()` fails, although the tenant exists. Make listeners `async`.
- Doing slow work in a plugin hook. The caller waits for it.

### Advanced notes

- `onTenantResolved` runs on **every** request. Keep it fast.
- Events stay in one process. They are not a message queue.
- All event names are in the [API reference](api.md#events).

## Share data between tenants

**Simple explanation:** Sometimes Acme wants to show one document to Globex. A share is a guest pass for one item.

```js
import { createTenant } from '@node-tenant/tenant-core';
import { createMemoryAdapter } from '@node-tenant/tenant-core/testing';

const tenant = createTenant({ adapter: createMemoryAdapter() });
const acme = await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' });
const globex = await tenant.addTenant({ name: 'Globex Inc', slug: 'globex' });

await tenant.manager.shareResource({
  resourceType: 'document',
  resourceId: 'doc_1',
  ownerTenantId: acme.id,
  targetTenantId: globex.id,
  permission: 'read',
  expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // one day
});

const check = (required) =>
  tenant.manager.canAccessResource({ tenantId: globex.id, resourceType: 'document', resourceId: 'doc_1', required });
console.log(await check('read'), await check('write'));
// Output: true false
```

**What happened here?** Globex may read the document, not change it. After one day the pass stops working.

Permission order: `owner` ≥ `admin` ≥ `write` ≥ `read`.

### Common Mistakes

- Thinking a share changes your queries. It is only a yes/no answer. Your code loads the document.
- Asking `canAccessResource()` whether the **owner** may read an item that was never shared. It answers `false`, because it only knows shares. Check ownership in your own data first.

### Advanced notes

- **Security:** `shareResource()` does not check that the resource exists or that the caller owns it, and the library keeps no record of owners. A tenant that names itself as the target of someone else's item gets access to it. Before you call it, check in your own data that `ownerTenantId` is the current tenant and owns the item.
- `canAccessResource()` answers `false` when `tenantId`, `resourceType` or `resourceId` is empty (0.3.3 or later; update if you use an older version).
- Shares with an unreadable `expiresAt` count as expired.

## Organizations

**Simple explanation:** An organization groups the tenants of one company. Example: Acme Group runs Acme India and Acme USA.

```js
import { createTenant } from '@node-tenant/tenant-core';
import { createMemoryAdapter } from '@node-tenant/tenant-core/testing';

const tenant = createTenant({ adapter: createMemoryAdapter() });

const group = await tenant.manager.createOrganization({ name: 'Acme Group', slug: 'acme_group' });
await tenant.addTenant({ name: 'Acme India', slug: 'acme_india', organizationId: group.id });
const usa = await tenant.addTenant({ name: 'Acme USA', slug: 'acme_usa' });
await tenant.manager.attachTenant(usa.id, group.id); // add an existing tenant

const sites = await tenant.manager.getTenantsForOrg(group.id);
console.log(sites.map((site) => site.slug));
// Output: [ 'acme_india', 'acme_usa' ]
```

**What happened here?** One tenant joined at creation, the other one later.

### Let a company admin switch tenants

Your app says who is an admin. The library checks it on every request.

<!-- run-only -->
```js
import { createTenant } from '@node-tenant/tenant-core';
import { createMemoryAdapter } from '@node-tenant/tenant-core/testing';

const tenant = createTenant({
  adapter: createMemoryAdapter(),
  orgAccess: {
    getRole: async (userId, organizationId) => (userId === 'priya' ? 'orgAdmin' : null), // ask YOUR database
    secret: process.env.SWITCH_SECRET ?? 'demo-only-secret-with-32-characters!',
  },
});
const group = await tenant.manager.createOrganization({ name: 'Acme Group', slug: 'acme_group' });
await tenant.addTenant({ name: 'Acme India', slug: 'acme_india', organizationId: group.id });

const { token } = await tenant.switchTenant('priya', 'acme_india');
const allowed = await tenant.verifySwitch({ userId: 'priya', token });
const stolen = await tenant.verifySwitch({ userId: 'sam', token });
console.log(allowed.ok, stolen.ok, stolen.reason);
// Output: true false user_mismatch
```

**What happened here?** Priya got a signed token for Acme India. Sam cannot use Priya's token.

In Express, protect admin routes with `tenant.orgAdminMiddleware()`. The tested example is [`org-admin.js`](https://github.com/anupamvishwakarma-mern/node-tenant/blob/main/examples/express-any-database/org-admin.js).

### Common Mistakes

- Deleting an organization that still has tenants. It throws. Pass `{ detachTenants: true }` to take them out first.
- Moving a tenant directly to another organization. Call `detachTenant()` first.
- Keeping the switch token in `localStorage`. Use an httpOnly cookie or a server session.
- Keeping the demo secret from this page. Set your own `SWITCH_SECRET`.

### Advanced notes

- The library never stores users and never handles login.
- `getRole()` runs on every admin request and must answer within `roleTimeoutMs`. An error or a timeout means "no".
- Every switch and every refusal is written to the audit log, even with `auditEnabled: false`.

## Background jobs and queues

**Simple explanation:** A job runs later, outside the request. The name badge is gone. So put the tenant id on the job, like an address on a parcel.

```js
import { createTenant } from '@node-tenant/tenant-core';
import { createMemoryAdapter } from '@node-tenant/tenant-core/testing';

const tenant = createTenant({ adapter: createMemoryAdapter() });
await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' });
const queue = []; // stands in for a real queue

// In a request: save the tenant id with the job
await tenant.runAsTenant('acme', async () => {
  queue.push({ tenantId: tenant.currentOrThrow().id, email: 'rahul@acme.com' });
});

// In the worker: run the job as that tenant
for (const job of queue) {
  const owner = await tenant.getTenant(job.tenantId);
  if (owner?.status !== 'active') continue; // deleted or paused: skip
  await tenant.runAsTenant(job.tenantId, async () => {
    console.log(`send mail to ${job.email} for ${tenant.current().slug}`);
  });
}
// Output: send mail to rahul@acme.com for acme
```

**What happened here?** The worker put the badge back on with `runAsTenant()`.

A cron job (a job on a timer) loops over all active tenants:

```js
import { tenant } from './tenant.js';

for (const one of await tenant.listTenants({ status: 'active' })) {
  await tenant.runAsTenant(one.id, async () => {
    console.log('cleaning up', one.slug);
  });
}
```

**What happened here?** Each round runs as one tenant.

### Common Mistakes

- Forgetting the tenant id in the job. The worker cannot guess it.
- Expecting `runAsTenant()` to refuse a suspended tenant. It does not check the status. Check it yourself.

### Advanced notes

- Take the tenant id from the context, never from user input.
- `runAsTenant()` calls can be nested. The outer tenant comes back afterwards.
- Every `runAsTenant()` reads the tenant from storage. Group the work of one tenant in one call.

## Cache

**Simple explanation:** A cache remembers answers. If two tenants share a key, one sees the other's answer. Put the tenant in every key.

```js
import { createTenant, tenantCacheKey } from '@node-tenant/tenant-core';
import { createMemoryAdapter } from '@node-tenant/tenant-core/testing';

const tenant = createTenant({ adapter: createMemoryAdapter() });
await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' });
await tenant.addTenant({ name: 'Globex Inc', slug: 'globex' });
const cache = new Map(); // or Redis

await tenant.runAsTenant('acme', async () => cache.set(tenantCacheKey('stats'), 'Acme stats'));

console.log(await tenant.runAsTenant('acme', async () => cache.get(tenantCacheKey('stats'))));
console.log(await tenant.runAsTenant('globex', async () => cache.get(tenantCacheKey('stats'))));
// Output:
// Acme stats
// undefined
```

**What happened here?** The keys look like `tenant:<id>:stats`. Globex has a different key, so it finds nothing.

### Common Mistakes

- Using a plain key such as `'stats'`.
- Building the key at the top of a file. There is no tenant there, so it throws.

### Advanced notes

The parts are joined with `:`. Do not put raw user text with `:` in them, or two different lists of parts can give the same key.
