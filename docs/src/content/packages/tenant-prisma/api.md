# API reference


## createTenantIdClient

**Simple explanation:** Makes the scoped client for the `tenantId` strategy.

`createTenantIdClient(prisma, options?)` → a client with the same type

Options: [Configuration](configuration.md#createtenantidclient-options).

| Error | When |
|---|---|
| `... ran without a tenant context` | No current tenant |
| `Refusing to write tenantId...` | You set another tenant's id |
| `Refusing ...` on `connect` or a foreign key | The other row belongs to another tenant |
| `no model has a "x" field` | Wrong `field`, or no tenant table |
| `Could not read the Prisma data model` | The value is not a Prisma client |

```js
import { createTenantIdClient } from '@node-tenant/tenant-prisma';
import { prisma } from './db.js';
import { tenant } from './tenant.js';

const db = createTenantIdClient(prisma);
await tenant.runAsTenant('acme', async () => {
  await db.user.create({ data: { name: 'Rahul', email: 'rahul@acme.com' } });
  console.log(await db.user.updateMany({ data: { email: 'new@acme.com' } }));
});
// Output: { count: 1 }
```

**What happened here?** "All users" means all users of Acme.

### Common Mistakes

- Creating it inside a route. Create it once, in `db.js`.

### Advanced notes

It uses Prisma client extensions. The original `prisma` stays unchanged.

## useTenantPrisma

**Simple explanation:** Returns the right client for the current tenant and its strategy.

`useTenantPrisma(prisma, options?)` → a client with the same type. It throws without a tenant.

| Strategy | What you get |
|---|---|
| `tenantId` | The scoped client |
| `schema`, `database` | The client from `getClient` |

| Error | When |
|---|---|
| `The "schema" strategy needs options.getClient(key)` | `getClient` is missing |
| `getClient("acme") returned nothing` | Your function has no `return` |
| `"public" is a database schema of its own` | A reserved slug (0.3.2+) |
| `was used by another tenant` | A reused slug (0.3.2+). Drop or rename the schema, then restart |

`disconnectTenantPrisma(prisma, key?)` (0.3.2+) disconnects and forgets the clients of one key, or all of them.
| `Unsafe schema name` | The name has other characters than `a-z`, `0-9`, `_` |

```js
import { useTenantPrisma } from '@node-tenant/tenant-prisma';
import { prisma } from './db.js';
import { tenant } from './tenant.js';

await tenant.runAsTenant('acme', async () => {
  console.log(await useTenantPrisma(prisma).user.count());
});
// Output: 0
```

**What happened here?** Acme uses `tenantId`, so we got the scoped client.

### Common Mistakes

- Calling it once at the top of a file. Call it inside the request.

### Advanced notes

For the `tenantId` strategy, the options of the first call count. The client is then kept.

## Other exports

**Simple explanation:** Two small helpers.

| Export | What it is |
|---|---|
| `CONTROL_LAYER_MODELS` | Names of the tenant list models. They are never filtered. |
| `TenantContextManager` | The same as in [`tenant-core`](../tenant-core/api.md) |

```js
import { CONTROL_LAYER_MODELS } from '@node-tenant/tenant-prisma';

console.log([...CONTROL_LAYER_MODELS].includes('Tenant'));
// Output: true
```

### Common Mistakes

- Giving your own tenant table one of these names, such as `AuditLog`. It would not be filtered.

### Advanced notes

Types: `TenantIdClientOptions`, `TenantPrismaOptions`.
