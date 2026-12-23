# Concepts


The big ideas live in [tenant-core: Concepts](../tenant-core/concepts.md). This page shows what is saved, and where.

**Terms**

| Term | Meaning |
|---|---|
| Tenant | One customer of your app, e.g. "Acme Corp". |
| Storage adapter | The place where the list of tenants is saved. |
| Tenant tables | The tables this package uses: `tenants`, `tenant_domains`, `audit_logs`, and a few more. |

## Tenancy model and isolation

**Simple explanation:** All tenants are on one list. The strategy decides where their data lives.

```js
import { prisma } from './db.js';
import { tenant } from './tenant.js';

await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' });
console.log(await prisma.tenant.findMany({ select: { slug: true, strategy: true } }));
// Output: [ { slug: 'acme', strategy: 'tenantId' } ]
```

**What happened here?** The list is a normal Prisma table. The `strategy` column says how Acme's data is kept.

### Common Mistakes

- Expecting this package to filter your queries. It only keeps the list.
- Your own model called `Tenant` or `AuditLog`. The names clash.

### Advanced notes

`tenant-prisma` never filters the six tenant tables, because the list is needed before a tenant is known.

## Tenant identification

**Simple explanation:** The resolver asks this storage: "who is `acme`?"

| Resolver | Table | Column |
|---|---|---|
| `subdomain`, `path` | `tenants` | `slug` (unique) |
| `domain` | `tenant_domains` | `domain` (unique) |
| `header` | `tenants` | `id`, then `slug` |

```js
import { createTenant } from '@node-tenant/tenant-core';
import { createPrismaStorage } from '@node-tenant/tenant-storage-prisma';
import { prisma } from './db.js';

const storage = createPrismaStorage(prisma);
const tenant = createTenant({ resolver: 'domain', storage });

const acme = await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' });
await storage.createDomain({ tenantId: acme.id, domain: 'www.acme.com', isPrimary: true });

const found = await tenant.resolver({ hostname: 'www.acme.com' });
console.log(found.tenantId === acme.id);
// Output: true
```

**What happened here?** The storage found the tenant by its full domain.

### Common Mistakes

- Saving `https://www.acme.com`. Save only `www.acme.com`.

### Advanced notes

All resolvers: [tenant-core](../tenant-core/concepts.md#tenant-identification).

## Tenant lifecycle

**Simple explanation:** Each action of `tenant-core` changes rows in these tables.

```js
import { prisma } from './db.js';
import { tenant } from './tenant.js';

const acme = await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' });
await tenant.manager.updateTenant(acme.id, { status: 'suspended' });
console.log((await tenant.getTenant('acme')).status);

// Delete Acme
await tenant.deleteTenant('acme');
console.log(await tenant.getTenant('acme'));
console.log(await prisma.auditLog.count({ where: { tenantId: acme.id } }));
// Output:
// suspended
// null
// 1
```

**What happened here?** The tenant row is gone. Its domains, relationships and shares were deleted with it. Its audit logs stay, so you keep the history.

To delete the tenant's app data too, use `{ deleteData: true }` with [`tenant-prisma`](../tenant-prisma/concepts.md#tenant-lifecycle).

### Common Mistakes

- Deleting a tenant without `{ deleteData: true }`. Its app rows stay without an owner.

### Advanced notes

Deleting an organization that still has tenants is refused by `tenant-core`. See [Organizations](../tenant-core/guides.md#organizations).

## The current tenant (context)

**Simple explanation:** The storage is read before the context exists. It does not need a current tenant.

```js
import { tenant } from './tenant.js';

const all = await tenant.listTenants(); // works outside a request
```

**What happened here?** You can list tenants in scripts and admin pages. See [tenant-core: context](../tenant-core/concepts.md#the-current-tenant-context).

### Common Mistakes

- Showing `listTenants()` on a public page. It returns every customer.

### Advanced notes

A change in the storage counts from the next request.
