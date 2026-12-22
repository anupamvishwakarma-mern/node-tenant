# API reference


## tenantMiddleware

**Simple explanation:** Creates the Express middleware that finds the tenant.

`tenantMiddleware(options)` → Express `RequestHandler`

| Parameter | Type | Note |
|---|---|---|
| `options` | `TenantMiddlewareOptions` | See [Configuration](configuration.md#tenantmiddleware-options) |

It does not throw. Problems go to `next(err)`.

```js
import { tenantMiddleware } from '@node-tenant/tenant-express';
import { tenant } from './tenant.js';

app.use(tenantMiddleware({ manager: tenant.manager, resolver: tenant.resolver }));
```

**What happened here?** Every route below this line needs a tenant.

### Common Mistakes

- Writing `app.use(tenantMiddleware)` without calling it.

### Advanced notes

It wraps `createHttpTenantMiddleware()` from `tenant-core`. It also fires `tenant.resolved` on every request.

## getCurrentTenant

**Simple explanation:** Returns the tenant of the current request.

`getCurrentTenant()` → `TenantContext`: `{ id, slug, strategy, organizationId, config, orgAdmin }`

It throws `[tenant-core] No tenant context active...` when there is no tenant.

```js
import { createTenant } from '@node-tenant/tenant-core';
import { createMemoryAdapter } from '@node-tenant/tenant-core/testing';
import { getCurrentTenant } from '@node-tenant/tenant-express';

const tenant = createTenant({ adapter: createMemoryAdapter() });
await tenant.addTenant({ name: 'Acme Corp', slug: 'acme', config: { plan: 'pro' } });

await tenant.runAsTenant('acme', async () => {
  const { slug, config } = getCurrentTenant();
  console.log(slug, config.plan);
});
// Output: acme pro
```

**What happened here?** The function also works in scripts, inside `runAsTenant()`.

### Common Mistakes

- Expecting `name` in the result. The context has no name. Use `await tenant.getTenant(id)`.

### Advanced notes

`organizationId` and `orgAdmin` can be `undefined`.

## Resolvers

**Simple explanation:** These come from `tenant-core`. They are exported here to save you one import.

| Function | Returns |
|---|---|
| `subdomainResolver(storage)` | Resolver for `acme.myapp.com` |
| `domainResolver(storage)` | Resolver for saved domains |
| `pathResolver(storage, position = 1)` | Resolver for `/acme/...` |
| `headerResolver(storage, headerName = 'x-tenant-id')` | Resolver for a header |
| `chainResolvers(...resolvers)` | Tries them in order |

```js
import { createMemoryAdapter } from '@node-tenant/tenant-core/testing';
import { chainResolvers, headerResolver, subdomainResolver } from '@node-tenant/tenant-express';

const { storage } = createMemoryAdapter();
const resolver = chainResolvers(subdomainResolver(storage), headerResolver(storage));
console.log(await resolver({ hostname: 'nobody.localhost', headers: {} }));
// Output: null
```

**What happened here?** No resolver found a tenant, so the answer is `null`.

### Common Mistakes

- Passing `tenant` instead of `tenant.storage`.

### Advanced notes

TypeScript types exported here: `TenantMiddlewareOptions`. All other types are in [tenant-core](../tenant-core/api.md).
