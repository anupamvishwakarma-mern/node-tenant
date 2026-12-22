# Configuration


## createTenant options

**Simple explanation:** You configure everything in one call. You need an `adapter` or a `storage`. The rest has defaults.

| Name | Type | Default | Description |
|---|---|---|---|
| `adapter` | `TenantDBAdapter` | — | Your database. Gives you storage, `tenant.db()` and migrations. |
| `storage` | `StorageAdapter` | the adapter's storage | Where the tenant list is saved. Required without `adapter`. |
| `strategy` | `'tenantId' \| 'schema' \| 'database'` | `'tenantId'` | Default strategy for new tenants. |
| `resolver` | `'header' \| 'subdomain' \| 'domain' \| 'path'` or a function | `'header'` | How to find the tenant. |
| `headerName` | `string` | `'x-tenant-id'` | Header for the `'header'` resolver. |
| `pathPosition` | `number` | `1` | URL part for the `'path'` resolver. `1` is the first. |
| `database` | `DatabaseAdapter` | built from `adapter` | Manual wiring for `schema` and `database`. |
| `auditEnabled` | `boolean` | `true` | Write audit logs for tenant actions. |
| `orgAccess` | `OrgAccessOptions` | — | Turns on organization admin switching. |

```js
import { createTenant } from '@node-tenant/tenant-core';
import { mongooseStorage } from '@node-tenant/tenant-storage-mongodb';

export const tenant = createTenant({
  storage: mongooseStorage(),   // where tenant records are saved
  strategy: 'tenantId',         // default: 'tenantId'
  resolver: 'header',           // 'subdomain' | 'domain' | 'path' | 'header' | your own function
  headerName: 'x-tenant-id',    // only for the 'header' resolver (default 'x-tenant-id')
});
console.log(typeof tenant.middleware);
// Output: function
```

**What happened here?** You picked the `header` resolver. Now the tenant comes from the `x-tenant-id` header.

### Common Mistakes

- Setting `headerName` with another resolver. It has no effect on finding the tenant there.
- Counting `pathPosition` from 0. It starts at 1.

### Advanced notes

- `storage` and `database` win over the matching parts of `adapter`.
- `auditEnabled: false` does not turn off the audit of organization admin switches.

## Middleware options

**Simple explanation:** These options decide what happens when no tenant is found.

| Name | Type | Default | Description |
|---|---|---|---|
| `required` | `boolean` | `true` | `false` lets requests without a tenant continue. |
| `onNotFound` | `(req, res, next) => void` | 401 JSON | Your own answer when no tenant is found. |

```js
import { tenant } from './tenant.js';

app.use(
  tenant.middleware({
    onNotFound: (req, res) => res.redirect('https://example.com/find-your-company'),
  }),
);
```

**What happened here?** Visitors without a tenant go to another page.

### Common Mistakes

- Setting `onNotFound` together with `required: false`. Then `onNotFound` never runs.

### Advanced notes

The 403 answer for paused tenants cannot be changed with these options.

## orgAccess options

**Simple explanation:** Your app says who is an admin. The library signs a token so nobody can fake a switch.

| Name | Type | Default | Description |
|---|---|---|---|
| `getRole` | `(userId, organizationId) => 'orgAdmin' \| null` | — | Required. May be async. |
| `secret` | `string` | — | Required. At least 32 characters. |
| `ttlSeconds` | `number` | `28800` (8 hours) | How long a switch token works. |
| `roleTimeoutMs` | `number` | `3000` | How long to wait for `getRole`. After that, access is denied. |

Create a secret:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

### Common Mistakes

- Writing the secret in your code. Keep it in an environment variable.

### Advanced notes

Changing the secret makes all existing switch tokens invalid at once.

## Environment variables

**Simple explanation:** An environment variable is a setting outside your code. `tenant-core` reads none. Your app reads them and passes the values in.

The names below are only examples from these docs:

| Name | Type | Default | Description |
|---|---|---|---|
| `DATABASE_URL` | `string` | — | Connection string for your adapter |
| `SWITCH_SECRET` | `string` | — | Value for `orgAccess.secret` |

```bash
DATABASE_URL="mongodb://localhost:27017/myapp" node server.js
```

### Common Mistakes

- Expecting `DATABASE_URL` to work without passing it to your adapter.

### Advanced notes

Check required variables at startup, so a missing value stops the app at once.
