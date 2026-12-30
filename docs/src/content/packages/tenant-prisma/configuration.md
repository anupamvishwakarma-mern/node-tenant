# Configuration


## createTenantIdClient options

**Simple explanation:** Most apps need no options.

| Name | Type | Default | Description |
|---|---|---|---|
| `field` | `string` | `'tenantId'` | Name of the tenant column in your models. |
| `exclude` | `string[]` | `[]` | Models that are never filtered, although they have the field. |
| `deleteWithTenant` | `boolean` | `true` | `deleteTenant(..., { deleteData: true })` also deletes these rows. |

```js
import { createTenantIdClient } from '@node-tenant/tenant-prisma';
import { prisma } from './db.js';

try {
  createTenantIdClient(prisma, { field: 'companyId' });
} catch (err) {
  console.log(err.message.slice(0, 48));
}
// Output: [tenant-prisma] no model has a "companyId" field
```

**What happened here?** A wrong field name stops the app at startup. Otherwise nothing would be filtered.

### Common Mistakes

- Adding a model to `exclude` to silence an error. All tenants then see its rows.

### Advanced notes

Use the model name as in your schema: `exclude: ['Invoice']`.

## useTenantPrisma options

**Simple explanation:** The options above, plus the settings for one client per tenant.

| Name | Type | Default | Description |
|---|---|---|---|
| `getClient` | `(key, ctx) => PrismaClient` | — | Required for `schema` and `database`. Creates a client for one tenant. |
| `schemaPrefix` | `string` | — | `'app'` gives the key `app_acme` (`schema` strategy). |
| `maxClients` | `number` | No limit | 0.3.2+. Keeps this many tenant clients and disconnects the least recently used one. |
| `allowSlugReuse` | `boolean` | `false` | 0.3.2+. Allow a new tenant with an earlier tenant's slug. Only if you drop its schema / database. |
| `strategyOverrides` | `Record<tenantId, strategy>` | — | Another strategy for single tenants. |

```js
import { createTenant } from '@node-tenant/tenant-core';
import { createMemoryAdapter } from '@node-tenant/tenant-core/testing';
import { useTenantPrisma } from '@node-tenant/tenant-prisma';
import { prisma } from './db.js';

const { storage } = createMemoryAdapter();
const tenant = createTenant({ strategy: 'schema', storage });
await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' });

await tenant.runAsTenant('acme', async () => {
  useTenantPrisma(prisma, {
    schemaPrefix: 'app',
    getClient: (key) => {
      console.log(key);
      return prisma; // demo only: return a client for this schema
    },
  });
});
// Output: app_acme
```

**What happened here?** `getClient` got the checked schema name.

### Common Mistakes

- `schemaPrefix: 'app_'`. The underscore is added for you.

### Advanced notes

`getClient` runs once per tenant. Its result is kept.

## Environment variables

**Simple explanation:** The package reads none. Prisma reads your database URL.

| Name | Type | Default | Description |
|---|---|---|---|
| `DATABASE_URL` | `string` | — | The usual name in `schema.prisma` |

```bash
# .env
DATABASE_URL="postgresql://USER:PASSWORD@localhost:5432/my_tenant_app"
```

### Common Mistakes

- Putting `.env` into git.

### Advanced notes

Prisma 7 does not read `.env` by itself. Start with `node --env-file=.env server.js`.
