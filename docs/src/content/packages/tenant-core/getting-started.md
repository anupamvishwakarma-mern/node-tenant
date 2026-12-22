# Getting started


You will build a small Express app with two customers. You need no database.

## Prerequisites

**Simple explanation:** You need Node.js and a terminal. A real app also needs a database, but not today.

| Requirement | Version | Note |
|---|---|---|
| Node.js | TODO: [minimum version for this package] | The repository itself needs 20 or newer, and CI tests on 20. |
| Express | Optional | `tenant.middleware()` also works with plain `node:http`. |
| Database | Optional here | Each database package lists its own needs. |
| Peer dependencies | None | A peer dependency is a package you must install yourself. |

```bash
node --version
```

### Common Mistakes

- Using `import` without `"type": "module"` in `package.json`. Node then stops with "Cannot use import statement outside a module".

### Advanced notes

The package ships ES modules, CommonJS and TypeScript types. `require('@node-tenant/tenant-core')` works too.

## Installation

**Simple explanation:** Create a folder, then install two packages.

```bash
mkdir my-tenant-app
cd my-tenant-app
npm init -y
npm pkg set type=module
npm install express @node-tenant/tenant-core
```

### Common Mistakes

- Installing only `tenant-core` for a real app. It has no database driver. Add a [database package](guides.md#use-it-with-other-packages) too.

### Advanced notes

Install one version of `tenant-core` only. Two copies keep two separate tenant contexts, so the tenant gets lost between them.
Run `npm ls @node-tenant/tenant-core` to check.

## Quick Start

**Simple explanation:** The app reads the first part of the address. `acme.localhost` means tenant `acme`. Then it shows only Acme's users.

```
my-tenant-app/
├── package.json
└── server.js
```

<!-- serve -->
```js
// server.js — two customers, one app
import express from 'express';
import { createTenant } from '@node-tenant/tenant-core';
import { createMemoryAdapter } from '@node-tenant/tenant-core/testing';

const tenant = createTenant({
  strategy: 'tenantId',
  resolver: 'subdomain',
  adapter: createMemoryAdapter(), // keeps data in memory: for learning and tests only
});

await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' });
await tenant.addTenant({ name: 'Globex Inc', slug: 'globex' });

const app = express();
app.use(express.json());
app.use(tenant.middleware()); // every route below knows its tenant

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

Start it:

```bash
node server.js
# Output: Server ready on http://localhost:3000
```

Open a second terminal:

<!-- curl -->
```bash
# Add a user to Acme
curl -s -X POST http://acme.localhost:3000/users -H "content-type: application/json" -d '{"name":"Rahul"}'
# Output: {"name":"Rahul"}

# Acme sees Rahul
curl -s http://acme.localhost:3000/users
# Output: ["Rahul"]

# Globex sees nothing
curl -s http://globex.localhost:3000/users
# Output: []

# No tenant in the address
curl -s http://localhost:3000/users
# Output: {"error":"Tenant not found"}
```

**What happened here?** The middleware read the subdomain and found the tenant. `tenant.db('users')` used that tenant for every read and write.

> Windows PowerShell: use `curl.exe` instead of `curl`, or use Postman.

### Move to a real database

Change the adapter. Your routes stay the same.

```js
// tenant.js — the same setup on MongoDB
import { createTenant } from '@node-tenant/tenant-core';
import { createMongoAdapter } from '@node-tenant/tenant-mongodb';

export const tenant = createTenant({
  strategy: 'tenantId',
  resolver: 'subdomain',
  adapter: createMongoAdapter({ connection: process.env.DATABASE_URL ?? 'mongodb://localhost:27017/myapp' }),
});
```

**What happened here?** The tenants and users are now saved in MongoDB. They survive a restart.
With Mongoose models, follow the [5-Minute Quick Start](https://github.com/anupamvishwakarma-mern/node-tenant/blob/main/README.md#5-minute-quick-start).

### Common Mistakes

- Adding routes **before** `app.use(tenant.middleware())`. Those routes have no tenant.
- Using `createMemoryAdapter()` in production. All data is lost on restart.
- Calling `addTenant()` on every start with a real database. The second start fails because the slug exists. Use `ensureTenant()`.

### Advanced notes

- `resolver` defaults to `'header'`, not `'subdomain'`. Set it yourself, and read [Security](production.md#security-and-data-isolation) first.
- `createTenant()` checks your setup at startup. An unsupported strategy throws `UnsupportedStrategyError` at startup.
