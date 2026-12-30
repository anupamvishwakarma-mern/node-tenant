# Guides


## Use it with a database

**Simple explanation:** Three parts work together. The middleware finds the tenant, the storage keeps the list, the plugin filters the data.

```js
import express from 'express';
import mongoose from 'mongoose';
import { createTenant } from '@node-tenant/tenant-core';
import { tenantMiddleware } from '@node-tenant/tenant-express';
import { tenantIdPlugin } from '@node-tenant/tenant-mongoose';
import { mongooseStorage } from '@node-tenant/tenant-storage-mongodb';

await mongoose.connect('mongodb://127.0.0.1:27017/my_tenant_app');

const userSchema = new mongoose.Schema({ name: String });
userSchema.plugin(tenantIdPlugin);
const User = mongoose.model('User', userSchema);

const tenant = createTenant({ resolver: 'subdomain', storage: mongooseStorage() });

const app = express();
app.use(express.json());
app.use(tenantMiddleware({ manager: tenant.manager, resolver: tenant.resolver }));

app.get('/users', async (req, res) => res.json(await User.find()));
app.post('/users', async (req, res) => res.status(201).json(await User.create({ name: req.body.name })));
app.listen(3000);
```

**What happened here?** Every `User` query is filtered by the tenant of the request.

Other databases: [tenant-mongodb](/docs/tenant-mongodb), [tenant-postgres](/docs/tenant-postgres), [tenant-mysql](/docs/tenant-mysql), [tenant-sqlserver](/docs/tenant-sqlserver), [tenant-prisma](/docs/tenant-prisma).

### Common Mistakes

- Forgetting `userSchema.plugin(tenantIdPlugin)` on one model. That model is then shared by all tenants.

### Advanced notes

Use either `tenantMiddleware()` or `tenant.middleware()`, not both. Two of them look up the tenant twice.

## Middleware order

**Simple explanation:** Express runs middleware from top to bottom. Order decides what a route knows.

| Step | What | Why here |
|---|---|---|
| 1 | Body parser, logging | Need no tenant |
| 2 | Health check, sign-up | Must work without a tenant |
| 3 | Login | Your resolver may read `req.user` |
| 4 | `tenantMiddleware()` | Finds the tenant |
| 5 | "Is this user in this tenant?" | Needs the user and the tenant |
| 6 | Your routes | Know everything |
| 7 | Error handler | Always last |

<!-- serve -->
```js
import express from 'express';
import { createTenant } from '@node-tenant/tenant-core';
import { createMemoryAdapter } from '@node-tenant/tenant-core/testing';
import { getCurrentTenant, tenantMiddleware } from '@node-tenant/tenant-express';

const { manager, resolver, addTenant } = createTenant({ resolver: 'subdomain', adapter: createMemoryAdapter() });
await addTenant({ name: 'Acme Corp', slug: 'acme' });

const app = express();
app.use(express.json());
app.get('/health', (req, res) => res.send('ok'));                 // no tenant needed
app.use(tenantMiddleware({ manager, resolver }));
app.get('/orders', (req, res) => res.send(`orders of ${getCurrentTenant().slug}`));
app.use((err, req, res, next) => res.status(500).json({ error: 'Something went wrong' }));

app.listen(3000, () => console.log('ready'));
```

<!-- curl -->
```bash
curl -s http://localhost:3000/health
# Output: ok

curl -s http://acme.localhost:3000/orders
# Output: orders of acme

curl -s http://localhost:3000/orders
# Output: {"error":"Tenant not found"}
```

**What happened here?** The health check works for everyone. Orders need a tenant.

You can also protect one part of the app:

```js
import express from 'express';
import { tenantMiddleware } from '@node-tenant/tenant-express';
import { tenant } from './tenant.js';

const api = express.Router();
api.use(tenantMiddleware({ manager: tenant.manager, resolver: tenant.resolver }));
app.use('/api', api);
```

**What happened here?** Only routes under `/api` need a tenant.

### Common Mistakes

- Putting the error handler before the routes. It then sees no errors.
- Putting the health check after the middleware. Your load balancer gets 401.

### Advanced notes

Body parsers and upload middleware such as `multer` work before and after the tenant middleware. Place uploads **after** it: a request without a tenant then gets its 401 before the file is read.

Uploads after the tenant middleware need `tenant-core` 0.3.1 or newer. With an older version, place them before it.

**Security:** middleware that calls `next()` from its own shared queue or database connection can run your route with **no tenant or with another request's tenant**. Place it before the tenant middleware, or bind `next`:

```js
import { AsyncResource } from 'node:async_hooks';

app.use((req, res, next) => oldMiddleware(req, res, AsyncResource.bind(next)));
```

An `async` `onNotFound` that fails goes to your error handler from tenant-core 0.3.3. With an older version it ends the Node process, so update.

CORS: put `cors()` **before** the tenant middleware. A browser preflight has no tenant header, so it would get 401.

## Error handling

**Simple explanation:** "No tenant" is a normal answer (401), not an error. A broken database is an error, and it goes to your error handler.

| Situation | What happens |
|---|---|
| No tenant found | 401, or your `onNotFound` |
| Tenant paused | 403 `{"error":"Tenant is suspended"}` |
| Resolver or storage throws | `next(err)` |

<!-- serve -->
```js
import express from 'express';
import { createTenant } from '@node-tenant/tenant-core';
import { createMemoryAdapter } from '@node-tenant/tenant-core/testing';
import { tenantMiddleware } from '@node-tenant/tenant-express';

const { manager, resolver, addTenant } = createTenant({ resolver: 'subdomain', adapter: createMemoryAdapter() });
await addTenant({ name: 'Old Corp', slug: 'old', status: 'suspended' });

const app = express();
app.use(
  tenantMiddleware({
    manager,
    resolver,
    onNotFound: (req, res) => res.status(404).json({ error: `No company at ${req.hostname}` }),
  }),
);
app.get('/', (req, res) => res.send('welcome'));

app.listen(3000, () => console.log('ready'));
```

<!-- curl -->
```bash
curl -s http://nobody.localhost:3000/
# Output: {"error":"No company at nobody.localhost"}

curl -s http://old.localhost:3000/
# Output: {"error":"Tenant is suspended"}
```

**What happened here?** `onNotFound` sent our own 404. The paused tenant got 403.

### Common Mistakes

- Forgetting to answer in `onNotFound`. The request then hangs. Send a response or call `next()`.
- Calling `next()` in `onNotFound` and then `getCurrentTenant()` in the route. There is no tenant.

### Advanced notes

- The 403 answer has no option.
- Express 4 does not catch errors from `async` routes. Use `try/catch` and `next(err)` there. Express 5 does it for you.

## Add req.tenant

**Simple explanation:** Many Express apps like to have the tenant on `req`. The library does not set it, so add three lines.

```js
import { getCurrentTenant } from '@node-tenant/tenant-express';

app.use((req, res, next) => {
  req.currentTenant = getCurrentTenant(); // place it right after tenantMiddleware()
  next();
});
```

**What happened here?** Every later route can read `req.currentTenant`.

In TypeScript, tell Express about it:

```ts
import type { TenantContext } from '@node-tenant/tenant-core';

declare module 'express-serve-static-core' {
  interface Request {
    currentTenant?: TenantContext; // pick the name you use
  }
}
```

**What happened here?** TypeScript now knows the new field.

### Common Mistakes

- Changing `req.tenant` to switch the tenant. Queries use the context, so nothing changes.

### Advanced notes

Prefer `getCurrentTenant()` in services. They then do not depend on Express.

## Background jobs, queues and cache

**Simple explanation:** The tenant lives as long as the request. A job runs later, so save the tenant id with it.

```js
import { getCurrentTenant } from '@node-tenant/tenant-express';
import { tenantCacheKey } from '@node-tenant/tenant-core';

const jobs = [];
app.post('/reports', (req, res) => {
  jobs.push({ tenantId: getCurrentTenant().id, cacheKey: tenantCacheKey('report') });
  res.status(202).end();
});
```

**What happened here?** The job knows its tenant. The worker runs it with `tenant.runAsTenant(job.tenantId, ...)`.

Full examples: [jobs and queues](../tenant-core/guides.md#background-jobs-and-queues) and [cache](../tenant-core/guides.md#cache).

### Common Mistakes

- Sending `req` to a queue. Send the tenant id only.

### Advanced notes

If you use a cache for whole responses, the tenant must be part of its key. With the header resolver, the URL is the same for every tenant.
