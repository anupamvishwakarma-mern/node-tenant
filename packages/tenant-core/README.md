# @node-tenant/tenant-core

> The engine of `@node-tenant/tenant`. It finds the tenant of each request and keeps it for you.

[![npm version](https://img.shields.io/npm/v/@node-tenant/tenant-core)](https://www.npmjs.com/package/@node-tenant/tenant-core)

```bash
npm install @node-tenant/tenant-core
```

New to multi-tenancy? Start with the [5-Minute Quick Start](../../README.md#5-minute-quick-start).

## The 3-line setup

```js
// tenant.js — your whole multi-tenant setup
import { createTenant } from '@node-tenant/tenant-core';
import { mongooseStorage } from '@node-tenant/tenant-storage-mongodb';

export const tenant = createTenant({
  strategy: 'tenantId',       // 'tenantId' | 'schema' | 'database'
  resolver: 'subdomain',      // 'subdomain' | 'domain' | 'path' | 'header'
  storage: mongooseStorage(), // where tenant records are saved
});
```

Then one line in your Express app:

```js
import { tenant } from './tenant.js';

app.use(tenant.middleware());
// curl http://localhost:3000/users
// Output: {"error":"Tenant not found"}
```

**What happened here?** `createTenant()` wires everything together. `tenant.middleware()` finds the tenant of each request. No tenant → 401.

## What `tenant` gives you

| Property | What it does |
|---|---|
| `tenant.middleware()` | Express middleware. Finds the tenant, answers 401 / 403. |
| `tenant.addTenant({ name, slug })` | Creates a tenant (status `active`). |
| `tenant.ensureTenant({ name, slug })` | Same, but returns the existing tenant if the slug exists. |
| `tenant.getTenant(idOrSlug)` | Finds one tenant, or `null`. |
| `tenant.listTenants(filter?)` | Lists tenants, e.g. `{ status: 'active' }`. |
| `tenant.deleteTenant(idOrSlug, { deleteData })` | Deletes a tenant. `deleteData: true` also deletes its data. |
| `tenant.runAsTenant(idOrSlug, fn)` | Runs code as a tenant (scripts, cron jobs). |
| `tenant.current()` | The current tenant inside a request. |
| `tenant.manager` | The full `TenantManager` (events, plugins, sharing). |

All options:

```js
import { createTenant } from '@node-tenant/tenant-core';
import { mongooseStorage } from '@node-tenant/tenant-storage-mongodb';

export const tenant = createTenant({
  storage: mongooseStorage(),   // required — where tenant records are saved
  strategy: 'tenantId',         // default: 'tenantId'
  resolver: 'header',           // 'subdomain' | 'domain' | 'path' | 'header' | your own function
  headerName: 'x-tenant-id',    // only for the 'header' resolver (default 'x-tenant-id')
});
console.log(typeof tenant.middleware);
// Output: function
```

**What happened here?** You picked the `header` resolver. Now the tenant comes from the `x-tenant-id` header.

## Tenant slugs

A slug is the short name of a tenant, like `acme`. It becomes part of database names. So the library checks it **before** any database sees it.

Rules: only `a-z`, `0-9` and `_`. 1 to 50 characters.

```ts
import { isValidTenantSlug } from '@node-tenant/tenant-core';

console.log(isValidTenantSlug('acme_corp'));
console.log(isValidTenantSlug('acme-corp'));
console.log(isValidTenantSlug('acme; DROP DATABASE'));
// Output:
// true
// false
// false
```

**What happened here?** Dashes, spaces and SQL characters fail. `addTenant()` throws `InvalidTenantSlugError` for them.

## Tenant context

Inside a request, any function can read the current tenant.

```js
import { TenantContextManager } from '@node-tenant/tenant-core';

// In any function, inside a request:
app.get('/whoami', (req, res) => {
  const current = TenantContextManager.currentOrThrow();
  res.json({ slug: current.slug });
});
// curl http://acme.localhost:3000/whoami
// Output: {"slug":"acme"}
```

**What happened here?** The middleware stored the tenant for this request. You read it without passing it around.

## Organizations

An **organization** groups the tenants of one company. Example: Acme Group runs Acme India and Acme USA.

1. Create one: `tenant.manager.createOrganization({ name: 'Acme Group', slug: 'acme_group' })`.
2. Put tenants in it: `organizationId` in `addTenant()`, or `tenant.manager.attachTenant(tenantId, orgId)`.
3. List them: `tenant.manager.getTenantsForOrg(orgId)`.

Optional: let a company admin switch between its websites with `createTenant({ orgAccess })`. See the main README section "Organizations: one company, many websites" and the docs page **Organizations**.

## Advanced: `TenantManager`

`createTenant()` builds a `TenantManager` for you. You can also use it directly.

```ts
import { TenantManager, type StorageAdapter } from '@node-tenant/tenant-core';

declare const storage: StorageAdapter;
const manager = new TenantManager({ storage });

manager.on('tenant.created', (t) => console.log('new tenant:', t.slug));
await manager.createTenant({ name: 'Acme Corp', slug: 'acme', strategy: 'tenantId', status: 'active', config: {} });
// Output: new tenant: acme
```

**What happened here?** You listened to the `tenant.created` event. It fired when Acme was created.

## License

MIT
