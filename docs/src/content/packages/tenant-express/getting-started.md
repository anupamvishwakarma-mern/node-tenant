# Getting started


## Prerequisites

**Simple explanation:** You need Node.js and Express. This page needs no database.

| Requirement | Version | Note |
|---|---|---|
| Node.js | TODO: [minimum version for this package] | The repository needs 20 or newer. CI tests on 20. |
| `express` | 4.0.0 or newer | Peer dependency: you install it yourself. |
| Database | Optional here | Comes from a database package. |

```bash
node --version
```

### Common Mistakes

- Using `import` without `"type": "module"` in `package.json`.

### Advanced notes

The package ships ES modules, CommonJS and TypeScript types.

## Installation

**Simple explanation:** Create a folder and install three packages.

```bash
mkdir my-tenant-app
cd my-tenant-app
npm init -y
npm pkg set type=module
npm install express @node-tenant/tenant-core @node-tenant/tenant-express
```

### Common Mistakes

- Forgetting `tenant-core`. You need `createTenant()` from it.

### Advanced notes

All `@node-tenant` packages must share one `tenant-core`. Check with `npm ls @node-tenant/tenant-core`.

## Quick Start

**Simple explanation:** The app reads the subdomain. `acme.localhost` means tenant `acme`.

<!-- serve -->
```js
// server.js — each tenant gets its own answer
import express from 'express';
import { createTenant } from '@node-tenant/tenant-core';
import { createMemoryAdapter } from '@node-tenant/tenant-core/testing';
import { tenantMiddleware, getCurrentTenant } from '@node-tenant/tenant-express';

const tenant = createTenant({
  resolver: 'subdomain',
  adapter: createMemoryAdapter(), // keeps data in memory: for learning and tests only
});
await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' });

const app = express();
app.use(tenantMiddleware({ manager: tenant.manager, resolver: tenant.resolver }));

app.get('/me', (req, res) => {
  res.json({ slug: getCurrentTenant().slug });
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
curl -s http://acme.localhost:3000/me
# Output: {"slug":"acme"}

curl -s http://unknown.localhost:3000/me
# Output: {"error":"Tenant not found"}
```

**What happened here?** Acme exists, so the route ran. The second name is unknown, so the middleware answered 401.

> Windows PowerShell: use `curl.exe` instead of `curl`.

### Common Mistakes

- Passing `tenant` to `tenantMiddleware()`. It needs `manager` **and** `resolver`.
- Adding routes before the middleware. They have no tenant.

### Advanced notes

Replace `createMemoryAdapter()` with a real adapter for production. See [Guides](guides.md#use-it-with-a-database).
