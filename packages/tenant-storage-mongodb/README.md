# @node-tenant/tenant-storage-mongodb

> Saves your **list of tenants** in MongoDB.

[![npm version](https://img.shields.io/npm/v/@node-tenant/tenant-storage-mongodb)](https://www.npmjs.com/package/@node-tenant/tenant-storage-mongodb)

```bash
npm install @node-tenant/tenant-core @node-tenant/tenant-storage-mongodb
```

Every app must remember which tenants exist. This package is that memory.
Your app data (users, orders) is **not** stored here. `@node-tenant/tenant-mongoose` handles that.

## `mongooseStorage()` — with Mongoose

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

**What happened here?** `mongooseStorage()` uses the connection from `mongoose.connect()`. Tenants go into the `tenants` collection.

It works even if `mongoose.connect()` has not finished yet. It waits for the connection on first use.
Pass a connection to use another one: `mongooseStorage(myConnection)`.

## `createMongoStorage(db)` — with the native driver

```js
import { MongoClient } from 'mongodb';
import { createTenant } from '@node-tenant/tenant-core';
import { createMongoStorage } from '@node-tenant/tenant-storage-mongodb';

const client = await new MongoClient('mongodb://127.0.0.1:27017').connect();
const tenant = createTenant({ resolver: 'subdomain', storage: createMongoStorage(client.db('tenant-control')) });

await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' });
console.log(await client.db('tenant-control').collection('tenants').countDocuments());
// Output: 1
```

**What happened here?** Acme was saved in the `tenants` collection of `tenant-control`.

## Collections

| Collection | Contents |
|---|---|
| `tenants` | Tenants (`id`, `name`, `slug`, `strategy`, `status`, …) |
| `tenant_domains` | Custom domains, for `resolver: 'domain'` |
| `resource_shares` | Shared resources (permissions) |
| `audit_logs` | Audit log (`tenant.created`, …) |
| `tenant_organizations`, `tenant_relationships` | Used by future packages |

## Duplicate protection (automatic)

On first use, the adapter creates its indexes. A unique index on `tenants.slug` and on `tenant_domains.domain` stops two requests or servers from creating the same tenant at once.

```js
import './db.js';
import { tenant } from './tenant.js';

// Two requests send the same slug at once — only one tenant is created
const results = await Promise.allSettled([
  tenant.addTenant({ name: 'Wayne One', slug: 'wayne' }),
  tenant.addTenant({ name: 'Wayne Two', slug: 'wayne' }),
]);
console.log(results.filter((r) => r.status === 'fulfilled').length);
console.log(results.find((r) => r.status === 'rejected').reason.message);
// Output:
// 1
// [tenant-storage-mongodb] Tenant slug "wayne" already exists
```

**What happened here?** Both requests arrived together. MongoDB saved only one Wayne and rejected the other.

Until the unique slug or domain index exists (for example because old data has duplicates), reads work but new tenants, organizations and domains are refused. Node prints a warning. Fix the data, then call `ensureIndexes()` to see the exact error. The package tries again by itself. With 0.2.3 and older, the app kept creating tenants without that protection.
To manage indexes yourself, pass `{ autoIndex: false }`: `createMongoStorage(db, { autoIndex: false })` or `mongooseStorage(undefined, { autoIndex: false })`.

## License

MIT
