# API reference


## mongooseStorage

**Simple explanation:** Storage for apps with Mongoose.

`mongooseStorage(connection?, options?)` → `MongoStorageAdapter`

| Parameter | Type | Default |
|---|---|---|
| `connection` | Mongoose `Connection` | The default connection |
| `options` | `{ autoIndex?: boolean }` | `{ autoIndex: true }` |

Errors come on first use: Mongoose is not installed, or not connected.

```js
import { createTenant } from '@node-tenant/tenant-core';
import { mongooseStorage } from '@node-tenant/tenant-storage-mongodb';

const tenant = createTenant({ storage: mongooseStorage() });
```

### Common Mistakes

- Having two copies of Mongoose. The default connection of one is unknown to the other. Pass your connection.

### Advanced notes

It calls `createMongoStorage()` inside.

## createMongoStorage

**Simple explanation:** Storage for apps with the native driver.

`createMongoStorage(source, options?)` → `MongoStorageAdapter`

| Parameter | Type | Default |
|---|---|---|
| `source` | `Db`, or a function that returns a `Db` | — |
| `options` | `{ autoIndex?: boolean }` | `{ autoIndex: true }` |

```js
import { MongoClient } from 'mongodb';
import { createTenant } from '@node-tenant/tenant-core';
import { createMongoStorage } from '@node-tenant/tenant-storage-mongodb';

const client = new MongoClient('mongodb://127.0.0.1:27017');
const storage = createMongoStorage(async () => (await client.connect()).db('tenant-control'));
const tenant = createTenant({ storage });

await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' }); // connects here
console.log((await tenant.listTenants()).length);
await client.close();
// Output: 1
```

**What happened here?** The function ran on first use. If it fails, the next call tries again.

### Common Mistakes

- Passing a `MongoClient`. Pass a `Db`: `client.db('name')`.

### Advanced notes

The function runs once. Its result is kept.

## MongoStorageAdapter

**Simple explanation:** The object you get back. `tenant-core` calls it for you.

| Method | Note |
|---|---|
| `ensureIndexes()` | Creates all indexes now. Throws if one can't be built. |
| All `StorageAdapter` methods | See [tenant-core: Interfaces](../tenant-core/api.md#interfaces) |

`MONGO_STORAGE_INDEXES` is the list of indexes.

```js
import { MONGO_STORAGE_INDEXES } from '@node-tenant/tenant-storage-mongodb';

console.log(MONGO_STORAGE_INDEXES.filter((index) => index.unique).map((index) => index.collection));
// Output: [ 'tenants', 'tenant_organizations', 'tenant_domains', 'tenants' ]
```

**What happened here?** Three collections refuse doubles.

Errors:

| Message | From |
|---|---|
| `Tenant slug "x" already exists` | `createTenant()` |
| `Domain "x" already exists` | `createDomain()` |

### Common Mistakes

- Calling `storage.createTenant()` directly. It skips the slug check, events and audit log. Use `tenant.addTenant()`.

### Advanced notes

Types: `DbSource`, `MongoStorageOptions`, `MongoStorageAdapter`, `MongooseConnectionLike`.
