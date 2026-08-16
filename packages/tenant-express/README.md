# @node-tenant/tenant-express

> **Express.js middleware** for the `@node-tenant` ecosystem — effortlessly resolves tenant context from HTTP requests.
>
> 🌐 **Website:** [node-tenant.com](https://node-tenant.com)

[![npm version](https://img.shields.io/npm/v/@node-tenant/tenant-express)](https://www.npmjs.com/package/@node-tenant/tenant-express)
[![license](https://img.shields.io/npm/l/@node-tenant/tenant-express)](./LICENSE)

---

## Overview

`@node-tenant/tenant-express` provides middleware and resolvers to automatically identify which tenant is making an HTTP request in your Express application. It integrates perfectly with `@node-tenant/tenant-core` to establish the tenant context using Node.js `AsyncLocalStorage`.

---

## Table of Contents

- [Installation](#installation)
- [Quick Start](#quick-start)
- [Resolvers](#resolvers)
  - [Header Resolver](#header-resolver)
  - [Subdomain Resolver](#subdomain-resolver)
  - [Custom Resolver](#custom-resolver)
- [API Reference](#api-reference)
- [License](#license)

---

## Installation

```bash
npm install @node-tenant/tenant-core @node-tenant/tenant-express
```

> **Peer dependency**: `express >= 4.0.0` must be installed in your project.

---

## Quick Start

```ts
import express from 'express';
import { TenantManager, TenantContextManager } from '@node-tenant/tenant-core';
import { tenantMiddleware, headerResolver } from '@node-tenant/tenant-express';

const manager = new TenantManager({ /* storage, etc */ });
const app = express();

// Use the middleware globally (or on specific routes)
// This will look for a tenant slug in the 'x-tenant-id' header
app.use(tenantMiddleware({
  manager,
  resolver: headerResolver('x-tenant-id')
}));

app.get('/api/me', (req, res) => {
  // Access the resolved tenant context safely!
  const tenant = TenantContextManager.currentOrThrow();
  
  res.json({
    message: `Hello from tenant: ${tenant.name}`,
    tenantId: tenant.id
  });
});

app.listen(3000);
```

---

## Resolvers

Resolvers are strategies for extracting the tenant identifier (slug or ID) from an incoming Express request.

### Header Resolver

Extracts the tenant identifier from an HTTP header. Common in API-first applications.

```ts
import { headerResolver } from '@node-tenant/tenant-express';

// Looks for 'x-tenant-id' in headers
const resolver = headerResolver('x-tenant-id');
```

### Subdomain Resolver

Extracts the tenant identifier from the subdomain (e.g., `acme` in `acme.myapp.com`). You **must** provide the `storage` adapter so the resolver can lookup the tenant by its slug.

```ts
import { subdomainResolver } from '@node-tenant/tenant-express';

// Extracts subdomain and looks up tenant via storage.getTenantBySlug(subdomain)
const resolver = subdomainResolver(manager.storage);
```

### Custom Resolver

You can easily write your own resolver by implementing the `TenantResolver` signature: `(req: Request) => Promise<string | undefined>`

```ts
const jwtResolver = async (req) => {
  // Extract tenant ID from a decoded JWT token
  return req.user?.tenantId;
};

app.use(tenantMiddleware({ manager, resolver: jwtResolver }));
```

---

## API Reference

### `tenantMiddleware(options)`

Creates the Express middleware.

```ts
const middleware = tenantMiddleware({
  manager: managerInstance,
  resolver: myResolver,
  requireTenant: true // default: false
});
```

| Option | Type | Required | Description |
|---|---|---|---|
| `manager` | `TenantManager` | ✅ | Instance of `TenantManager` |
| `resolver` | `TenantResolver` | ✅ | Function to extract tenant ID/slug from request |
| `requireTenant` | `boolean` | ❌ | If true, returns 401 if no tenant is found. Default: `false`. |

---

## License

MIT © Anupam Vishwakarma
