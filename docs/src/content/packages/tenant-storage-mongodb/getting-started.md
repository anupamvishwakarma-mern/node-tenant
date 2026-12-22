# Getting started


## Prerequisites

**Simple explanation:** You need Node.js and a running MongoDB.

| Requirement | Version | Note |
|---|---|---|
| Node.js | TODO: [minimum version for this package] | The repository needs 20 or newer. CI tests on 20. |
| MongoDB | TODO: [minimum server version] | CI tests on MongoDB 7. |
| `mongodb` | 6.0.0 or newer | Peer dependency: a package you install yourself. |
| `mongoose` | 7.0.0 or newer | Optional. Only for `mongooseStorage()`. |

```bash
node --version
mongosh --eval "db.version()"
```

### Common Mistakes

- MongoDB is not running. The first request then waits and fails with a connection error.

### Advanced notes

The package is developed with `mongodb` 6 and `mongoose` 8.

## Installation

**Simple explanation:** Pick one line. It depends on how you talk to MongoDB.

With Mongoose:

```bash
npm install @node-tenant/tenant-core @node-tenant/tenant-storage-mongodb mongoose
```

With the native driver:

```bash
npm install @node-tenant/tenant-core @node-tenant/tenant-storage-mongodb mongodb
```

### Common Mistakes

- Installing this package next to `createMongoAdapter()`. The adapter has it inside.

### Advanced notes

Mongoose is loaded only when you call `mongooseStorage()` without a connection.

## Quick Start

**Simple explanation:** Connect, create a tenant, read it back.

```js
import mongoose from 'mongoose';
import { createTenant } from '@node-tenant/tenant-core';
import { mongooseStorage } from '@node-tenant/tenant-storage-mongodb';

await mongoose.connect('mongodb://127.0.0.1:27017/myapp');
const tenant = createTenant({ resolver: 'subdomain', storage: mongooseStorage() });

await tenant.ensureTenant({ name: 'Acme Corp', slug: 'acme' });
const acme = await tenant.getTenant('acme');
console.log(acme.name, acme.status);

await mongoose.disconnect();
// Output: Acme Corp active
```

**What happened here?** Acme is saved in the `tenants` collection of `myapp`. Run it again: `ensureTenant()` finds the same tenant.

For a full Express app, follow the [5-Minute Quick Start](https://github.com/anupamvishwakarma-mern/node-tenant/blob/main/README.md#5-minute-quick-start).

### Common Mistakes

- Calling `addTenant()` on every start. The second start fails because the slug exists.

### Advanced notes

`mongooseStorage()` also works before `mongoose.connect()` has finished. It waits on first use.
