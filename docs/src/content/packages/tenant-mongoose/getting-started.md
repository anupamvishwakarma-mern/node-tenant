# Getting started


## Prerequisites

**Simple explanation:** You need Node.js, a running MongoDB and Mongoose.

| Requirement | Version | Note |
|---|---|---|
| Node.js | TODO: [minimum version for this package] | The repository needs 20 or newer. CI tests on 20. |
| MongoDB | TODO: [minimum server version] | CI tests on MongoDB 7. |
| `mongoose` | 7.0.0 or newer | Peer dependency: you install it yourself. Tested with 8 and 9. |

```bash
node --version
mongosh --eval "db.version()"
```

### Common Mistakes

- MongoDB is not running. Queries then wait 10 seconds and fail.

### Advanced notes

Since tenant-mongoose 0.3.2, Mongoose 8.2.0 or later is required. Older versions don't filter `bulkWrite()`, so the plugin refuses to start on them.

## Installation

**Simple explanation:** Create a folder and install five packages.

```bash
mkdir my-tenant-app
cd my-tenant-app
npm init -y
npm pkg set type=module
npm install express mongoose @node-tenant/tenant-core @node-tenant/tenant-mongoose @node-tenant/tenant-storage-mongodb
```

### Common Mistakes

- Two copies of Mongoose in one project. Check with `npm ls mongoose`.

### Advanced notes

You can use [`tenant-mongodb`](/docs/tenant-mongodb) instead of `tenant-storage-mongodb`. See [Guides](guides.md#one-database-per-tenant).

## Quick Start

**Simple explanation:** Two companies use one app. Each sees only its own users.

<!-- serve -->
```js
// server.js
import express from 'express';
import mongoose from 'mongoose';
import { createTenant } from '@node-tenant/tenant-core';
import { tenantIdPlugin } from '@node-tenant/tenant-mongoose';
import { mongooseStorage } from '@node-tenant/tenant-storage-mongodb';

await mongoose.connect('mongodb://127.0.0.1:27017/my_tenant_app');

const userSchema = new mongoose.Schema({ name: String });
userSchema.plugin(tenantIdPlugin);
const User = mongoose.model('User', userSchema);

const tenant = createTenant({ strategy: 'tenantId', resolver: 'subdomain', storage: mongooseStorage() });
await tenant.ensureTenant({ name: 'Acme Corp', slug: 'acme' });
await tenant.ensureTenant({ name: 'Globex Inc', slug: 'globex' });

const app = express();
app.use(express.json());
app.use(tenant.middleware());

app.post('/users', async (req, res) => {
  const user = await User.create({ name: req.body.name });
  res.status(201).json({ name: user.name });
});
app.get('/users', async (req, res) => {
  res.json(await User.find({}, { _id: 0, name: 1 }));
});

app.listen(3000, () => console.log('Server ready on http://localhost:3000'));
```

```bash
node server.js
# Output: Server ready on http://localhost:3000
```

In a second terminal:

<!-- curl -->
```bash
curl -s -X POST http://acme.localhost:3000/users -H "content-type: application/json" -d '{"name":"Rahul"}'
# Output: {"name":"Rahul"}

curl -s http://acme.localhost:3000/users
# Output: [{"name":"Rahul"}]

curl -s http://globex.localhost:3000/users
# Output: []
```

**What happened here?** The routes never mention a tenant. The plugin saved and filtered `tenantId`.

> Windows PowerShell: use `curl.exe` instead of `curl`.

The same app in separate files: [5-Minute Quick Start](https://github.com/anupamvishwakarma-mern/node-tenant/blob/main/README.md#5-minute-quick-start).

### Common Mistakes

- Adding the plugin **after** `mongoose.model()`. It then has no effect. Add it before.
- Forgetting the plugin on one schema. That model is shared by all tenants.

### Advanced notes

`mongoose.plugin(tenantIdPlugin)` adds it to every schema. Do this only when no model is shared.
