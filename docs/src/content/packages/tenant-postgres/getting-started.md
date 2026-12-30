# Getting started


## Prerequisites

**Simple explanation:** You need Node.js and a running PostgreSQL with one empty database.

| Requirement | Version | Note |
|---|---|---|
| Node.js | TODO: [minimum version for this package] | The repository needs 20 or newer. CI tests on 20. |
| PostgreSQL | TODO: [minimum server version] | CI tests on PostgreSQL 16. |
| `pg` | 8.3.0 or newer (tenant-postgres 0.2.4+) | Peer dependency: a package you install yourself. |

Create the database `myapp`:

```bash
createdb myapp
```

### Common Mistakes

- The database in your connection string does not exist. The adapter creates tables, not this first database.

### Advanced notes

The database user needs these rights:

| Strategy | Rights |
|---|---|
| `tenantId` | Create tables in the `public` schema |
| `schema` | Also: create schemas in the database |
| `database` | Also: create databases (`CREATEDB`) |

Dropping tenant databases uses `WITH (FORCE)`. PostgreSQL has this since version 13.

## Installation

**Simple explanation:** Create a folder and install four packages.

```bash
mkdir my-tenant-app
cd my-tenant-app
npm init -y
npm pkg set type=module
npm install express pg @node-tenant/tenant-core @node-tenant/tenant-postgres
```

### Common Mistakes

- Forgetting `pg`. Node then says `Cannot find package 'pg'`.

### Advanced notes

Check that you have one `tenant-core`: `npm ls @node-tenant/tenant-core`.

## Quick Start

**Simple explanation:** Two companies share one database. Each sees only its own users.

<!-- serve -->
```js
// server.js
import express from 'express';
import { createTenant } from '@node-tenant/tenant-core';
import { createPostgresAdapter } from '@node-tenant/tenant-postgres';

const tenant = createTenant({
  strategy: 'tenantId',
  resolver: 'subdomain',
  adapter: createPostgresAdapter({ connection: 'postgres://user:pass@localhost:5432/myapp' }),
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

**What happened here?** The adapter created the `users` table on first use. Each row has a `tenant_id`, and every query filters by it.

> Windows PowerShell: use `curl.exe` instead of `curl`.

### Common Mistakes

- Writing your real password into the code. Use `DATABASE_URL`.
- Special characters in the password. Encode them, for example `@` as `%40`.

### Advanced notes

`createPostgresAdapter()` does not connect. The first query does.
