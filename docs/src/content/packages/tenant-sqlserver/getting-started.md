# Getting started


## Prerequisites

**Simple explanation:** You need Node.js and a running SQL Server with one empty database.

| Requirement | Version | Note |
|---|---|---|
| Node.js | TODO: [minimum version for this package] | The repository needs 20 or newer. CI tests on 20. |
| SQL Server | TODO: [minimum server version] | CI tests on SQL Server 2022. |
| `mssql` | 10.0.0 or newer | Peer dependency: a package you install yourself. |

Create the database `myapp`:

```bash
sqlcmd -S localhost -U your_user -Q "CREATE DATABASE myapp"
```

### Common Mistakes

- The database in your connection string does not exist. The adapter creates tables, not this first database.

### Advanced notes

The database user needs these rights:

| Strategy | Rights |
|---|---|
| `tenantId` | Create tables |
| `schema` | Also: create schemas and users, grant rights, and `EXECUTE AS` |
| `database` | Also: create and drop databases |

The adapter uses `OPENJSON`. SQL Server has it since version 2016.

## Installation

**Simple explanation:** Create a folder and install four packages.

```bash
mkdir my-tenant-app
cd my-tenant-app
npm init -y
npm pkg set type=module
npm install express mssql @node-tenant/tenant-core @node-tenant/tenant-sqlserver
```

### Common Mistakes

- Forgetting `mssql`. Node then says `Cannot find package 'mssql'`.

### Advanced notes

Check that you have one `tenant-core`: `npm ls @node-tenant/tenant-core`.

## Quick Start

**Simple explanation:** Two companies share one database. Each sees only its own users.

<!-- serve -->
```js
// server.js
import express from 'express';
import { createTenant } from '@node-tenant/tenant-core';
import { createSqlServerAdapter } from '@node-tenant/tenant-sqlserver';

const tenant = createTenant({
  strategy: 'tenantId',
  resolver: 'subdomain',
  adapter: createSqlServerAdapter({ connection: 'mssql://user:pass@localhost:1433/myapp?encrypt=false' }),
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

`createSqlServerAdapter()` does not connect. The first query does.
