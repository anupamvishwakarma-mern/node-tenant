# Concepts


The big ideas live in [tenant-core: Concepts](../tenant-core/concepts.md). This page shows what is saved, and where.

## Tenancy model and isolation

**Simple explanation:** This is the name list at the entrance. All tenants are on one list. The strategy decides where their data lives.

| Collection | Contents |
|---|---|
| `tenants` | Tenants (`id`, `name`, `slug`, `strategy`, `status`, …) |
| `tenant_domains` | Custom domains, for `resolver: 'domain'` |
| `tenant_organizations` | Groups of tenants |
| `tenant_relationships` | Links between two tenants |
| `resource_shares` | Shared resources (permissions) |
| `audit_logs` | Audit log (`tenant.created`, …) |

```js
import { MongoClient } from 'mongodb';
import { createTenant } from '@node-tenant/tenant-core';
import { createMongoStorage } from '@node-tenant/tenant-storage-mongodb';

const client = await new MongoClient('mongodb://127.0.0.1:27017').connect();
const tenant = createTenant({ resolver: 'subdomain', storage: createMongoStorage(client.db('tenant-control')) });

await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' });
console.log(await client.db('tenant-control').collection('tenants').countDocuments());
await client.close();
// Output: 1
```

**What happened here?** Acme was saved in the `tenants` collection of `tenant-control`.

### Common Mistakes

- Expecting this package to filter your queries. It only keeps the list.
- Using a collection called `tenants` for your own data in the same database.

### Advanced notes

A separate database for the list, such as `tenant-control`, lets you give it its own user and backups.

## Tenant identification

**Simple explanation:** The resolver asks this storage: "who is `acme`?"

| Resolver | Collection | Index |
|---|---|---|
| `subdomain`, `path` | `tenants` by `slug` | Unique, created for you |
| `domain` | `tenant_domains` by `domain` | Unique, created for you |
| `header` | `tenants` by `id`, then by `slug` | `slug` only |

```js
import { MongoClient } from 'mongodb';
import { createTenant } from '@node-tenant/tenant-core';
import { createMongoStorage } from '@node-tenant/tenant-storage-mongodb';

const client = await new MongoClient('mongodb://127.0.0.1:27017').connect();
const storage = createMongoStorage(client.db('tenant-control'));
const tenant = createTenant({ resolver: 'domain', storage });

const acme = await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' });
await storage.createDomain({ tenantId: acme.id, domain: 'www.acme.com', isPrimary: true });

const found = await tenant.resolver({ hostname: 'www.acme.com' });
console.log(found.tenantId === acme.id);
await client.close();
// Output: true
```

**What happened here?** The storage found the tenant by its full domain.

### Common Mistakes

- Saving `https://www.acme.com` as a domain. Save only `www.acme.com`.

### Advanced notes

Since 0.2.4 there is a unique index on `tenants.id`, which the middleware reads on every request. With an older version, [add it yourself](production.md#performance-and-limits).

## Tenant lifecycle

**Simple explanation:** Each action of `tenant-core` changes one or more records here.

```js
import { MongoClient } from 'mongodb';
import { createTenant } from '@node-tenant/tenant-core';
import { createMongoStorage } from '@node-tenant/tenant-storage-mongodb';

const client = await new MongoClient('mongodb://127.0.0.1:27017').connect();
const storage = createMongoStorage(client.db('tenant-control'));
const tenant = createTenant({ storage });

const acme = await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' });
await tenant.manager.updateTenant(acme.id, { status: 'suspended' });
console.log((await tenant.getTenant('acme')).status);

await tenant.deleteTenant('acme');
console.log(await tenant.getTenant('acme'));
console.log((await storage.listAuditLogs(acme.id)).map((log) => log.action));
await client.close();
// Output:
// suspended
// null
// [ 'tenant.created' ]
```

**What happened here?** The tenant is gone. Its audit log stays, so you keep the history.

There are no migrations for these collections. MongoDB creates them on first use.

### Common Mistakes

- Expecting `deleteTenant()` to remove domains, shares and relationships. MongoDB keeps them. A new tenant cannot use an old domain until you call `storage.deleteDomain(id)`.

### Advanced notes

Since 0.2.4, `updateTenant()` changes known fields only. `undefined` changes nothing, and `null` removes `organizationId` or `metadata`.

**Security:** since 0.2.4, ids, slugs and filter values must be non-empty text, so request JSON such as `{ "$ne": null }` finds nothing. With 0.2.3 and older, check the type yourself. Sharing the same resource with the same tenant again replaces the share.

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

The context is a copy from the start of the request. A change in the storage counts from the next request.
