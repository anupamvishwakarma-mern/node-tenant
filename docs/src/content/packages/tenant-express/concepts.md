# Concepts


The big ideas live in [tenant-core: Concepts](../tenant-core/concepts.md). This page shows how they look in Express.

## Tenancy model and isolation

**Simple explanation:** This package answers "who is it?". The database package answers "what may they see?". You need both.

| Job | Package |
|---|---|
| Find the tenant of the request | `tenant-express` + `tenant-core` |
| Keep the data of tenants apart | A database package |

```js
import { tenant } from './tenant.js';
import { getCurrentTenant } from '@node-tenant/tenant-express';

app.get('/plan', (req, res) => {
  const { slug, strategy } = getCurrentTenant();
  res.json({ slug, strategy, adapter: tenant.adapter?.displayName });
});
```

**What happened here?** The route knows its tenant and how the data is kept apart. The three strategies are explained in [tenant-core](../tenant-core/concepts.md#tenancy-model-and-isolation).

### Common Mistakes

- Thinking the middleware filters your queries. It does not touch the database.

### Advanced notes

The strategy is saved on each tenant. Two requests can use two strategies in the same app.

## Tenant identification

**Simple explanation:** A resolver reads the request and finds the tenant. Import it from this package or use `tenant.resolver`.

| Resolver | Reads | Express detail |
|---|---|---|
| `subdomainResolver(storage)` | First part of `req.hostname` | Follows `trust proxy` |
| `domainResolver(storage)` | Full `req.hostname` | Follows `trust proxy` |
| `pathResolver(storage, position = 1)` | A part of `req.url` | Your route keeps the tenant part |
| `headerResolver(storage, headerName = 'x-tenant-id')` | A header | Any client can send it |

**Security:**

- `subdomainResolver` takes the first label of any host: `acme.attacker.example` is Acme. Pass your domain (tenant-core 0.3.3 or later): `subdomainResolver(storage, { baseDomain: 'myapp.com' })`.
- In `chainResolvers(subdomainResolver(storage), headerResolver(storage))`, an unknown subdomain falls through to the header, which the client controls.
- `pathResolver` reads `req.url`, which Express shortens under a mount. In `app.use('/:t', router)` it reads the part **after** `/:t`. Use it in `app.use()` without a path.
- Always check that the signed-in user belongs to `getCurrentTenant()`, not to a value from the URL.

With the path resolver, the tenant stays in the route:

<!-- serve -->
```js
import express from 'express';
import { createTenant } from '@node-tenant/tenant-core';
import { createMemoryAdapter } from '@node-tenant/tenant-core/testing';
import { getCurrentTenant, pathResolver, tenantMiddleware } from '@node-tenant/tenant-express';

const { manager, storage, addTenant } = createTenant({ adapter: createMemoryAdapter() });
await addTenant({ name: 'Acme Corp', slug: 'acme' });

const app = express();
app.use(tenantMiddleware({ manager, resolver: pathResolver(storage) }));
app.get('/:tenant/users', (req, res) => res.json({ usersOf: getCurrentTenant().slug }));

app.listen(3000, () => console.log('ready'));
```

<!-- curl -->
```bash
curl -s http://localhost:3000/acme/users
# Output: {"usersOf":"acme"}
```

**What happened here?** The resolver read `acme` from the URL. The route starts with `/:tenant` because the URL does not change.

For a JWT, write a small function. See [tenant-core: JWT](../tenant-core/concepts.md#jwt).

### Common Mistakes

- Reading `req.params.tenant` to choose the data. Use `getCurrentTenant()`, which was checked.
- Adding the login middleware after `tenantMiddleware()`, when your resolver reads `req.user`.

### Advanced notes

- Behind a proxy, set `app.set('trust proxy', ...)` to your proxy's address. Setting it to `true` lets clients fake the host.
- In a mounted router, Express removes the mount path from `req.url`. `position` counts from there.

## Tenant lifecycle

**Simple explanation:** Tenants are created and deleted with `tenant-core`. Express only gives you the routes for it.

```js
import { tenant } from './tenant.js';

// Before the tenant middleware: a new company has no tenant yet
app.post('/tenants', async (req, res) => {
  try {
    const created = await tenant.addTenant({ name: req.body.name, slug: req.body.slug });
    res.status(201).json({ name: created.name, slug: created.slug });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});
```

**What happened here?** The route creates a tenant. A bad or used slug gives 400.

A paused tenant (`suspended` or `inactive`) gets 403 on its next request. See [tenant-core: lifecycle](../tenant-core/concepts.md#tenant-lifecycle) for update, delete and migrations.

### Common Mistakes

- Leaving this route open. Anyone could create tenants. Protect it with your login.
- Putting it after the tenant middleware. It would answer 401.

### Advanced notes

`deleteTenant()` can [drop a database](../tenant-core/concepts.md#tenant-lifecycle). Never connect it to a public route.

## The current tenant (context)

**Simple explanation:** `getCurrentTenant()` reads the name badge of the request. It works in any function, not only in routes.

```js
import { getCurrentTenant } from '@node-tenant/tenant-express';

function logAction(action) {
  console.log(`[${getCurrentTenant().slug}] ${action}`); // no req needed
}

app.post('/orders', (req, res) => {
  logAction('order created');
  res.status(201).end();
});
```

**What happened here?** `logAction()` found the tenant without a parameter.

| Function | Without a tenant |
|---|---|
| `getCurrentTenant()` | Throws |
| `tenant.current()` | Returns `undefined` |

### Common Mistakes

- Looking for `req.tenant`. It is not set. [Add it yourself](guides.md#add-reqtenant) if you want it.
- Calling `getCurrentTenant()` on a route with `required: false`. It throws when there is no tenant. Use `tenant.current()`.

### Advanced notes

`getCurrentTenant()` is the same as `TenantContextManager.currentOrThrow()`.
