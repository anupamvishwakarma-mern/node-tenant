# @node-tenant/tenant-express

> Extra Express helpers for `@node-tenant/tenant`.

[![npm version](https://img.shields.io/npm/v/@node-tenant/tenant-express)](https://www.npmjs.com/package/@node-tenant/tenant-express)

**Most apps don't need this package.** `app.use(tenant.middleware())` from `@node-tenant/tenant-core` already works with Express 4 and 5.
See the [5-Minute Quick Start](../../README.md#5-minute-quick-start).

Use this package when you want `getCurrentTenant()`, or when you build the `TenantManager` yourself.

```bash
npm install @node-tenant/tenant-core @node-tenant/tenant-express express
```

## Usage

```js
import express from 'express';
import { tenantMiddleware, getCurrentTenant } from '@node-tenant/tenant-express';
import { tenant } from './tenant.js';

const app = express();
app.use(tenantMiddleware({ manager: tenant.manager, resolver: tenant.resolver, required: false }));

app.get('/me', (req, res) => res.json({ slug: getCurrentTenant().slug }));
// curl http://acme.localhost:3000/me
// Output: {"slug":"acme"}
```

**What happened here?** `tenantMiddleware()` found the tenant. `getCurrentTenant()` read it inside the route.

## What the middleware does

1. It finds the tenant with the resolver (for example, from the subdomain).
2. No tenant → **401** `{"error":"Tenant not found"}`.
3. Tenant `suspended` or `inactive` → **403**.
4. Otherwise, the rest of the request runs as that tenant.

## Options

| Option | Default | Meaning |
|---|---|---|
| `manager` | — | Required. Use `tenant.manager`. |
| `resolver` | — | Required. Use `tenant.resolver`. |
| `required` | `true` | `false` = requests without a tenant continue (no 401). |
| `onNotFound` | 401 JSON | Your own response when no tenant is found. |

## Exports

- `tenantMiddleware(options)`
- `getCurrentTenant()` — current tenant; throws outside a tenant request.
- Re-exported from core: `headerResolver`, `subdomainResolver`, `domainResolver`, `pathResolver`, `chainResolvers`.

## License

MIT
