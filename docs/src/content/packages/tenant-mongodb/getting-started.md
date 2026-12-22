# Getting started


## Prerequisites

**Simple explanation:** You need Node.js and a running MongoDB.

| Requirement | Version | Note |
|---|---|---|
| Node.js | TODO: [minimum version for this package] | The repository needs 20 or newer. CI tests on 20. |
| MongoDB | TODO: [minimum server version] | CI tests on MongoDB 7. |
| `mongodb` | 6.0.0 or newer | Peer dependency: a package you install yourself. |

```bash
node --version
mongosh --eval "db.version()"
```

### Common Mistakes

- MongoDB is not running. The first query then waits and fails.

### Advanced notes

[Transactions](guides.md#transactions) need a replica set. A single MongoDB can be a replica set with one member.

## Installation

**Simple explanation:** Create a folder and install four packages.

```bash
mkdir my-tenant-app
cd my-tenant-app
npm init -y
npm pkg set type=module
npm install express mongodb @node-tenant/tenant-core @node-tenant/tenant-mongodb
```

### Common Mistakes

- Installing `tenant-storage-mongodb` as well. It is already inside.

### Advanced notes

Check that you have one `tenant-core`: `npm ls @node-tenant/tenant-core`.

## Quick Start

**Simple explanation:** Two tenants share one database. Each sees only its own users.

<!-- serve -->
```js
// server.js
import express from 'express';
import { createTenant } from '@node-tenant/tenant-core';
import { createMongoAdapter } from '@node-tenant/tenant-mongodb';

const tenant = createTenant({
  strategy: 'tenantId',
  resolver: 'subdomain',
  adapter: createMongoAdapter({ connection: 'mongodb://localhost:27017/myapp' }),
});
await tenant.ensureTenant({ name: 'Acme Corp', slug: 'acme' });
await tenant.ensureTenant({ name: 'Globex Inc', slug: 'globex' });

const app = express();
app.use(express.json());
app.use(tenant.middleware());

app.post('/users', async (req, res) => {
  const user = await tenant.db('users').insert({ name: req.body.name });
  res.status(201).json({ name: user.name });
});
app.get('/users', async (req, res) => {
  const users = await tenant.db('users').find();
  res.json(users.map((user) => user.name));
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
# Output: ["Rahul"]

curl -s http://globex.localhost:3000/users
# Output: []
```

**What happened here?** MongoDB has one `users` collection. Each document has a `tenantId`, and the adapter filters by it.

> Windows PowerShell: use `curl.exe` instead of `curl`.

### Common Mistakes

- Leaving the database name out of the connection string. MongoDB then uses `test`.

### Advanced notes

`createMongoAdapter()` does not connect. The first query does.
