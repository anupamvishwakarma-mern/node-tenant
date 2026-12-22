# Getting started


## Prerequisites

**Simple explanation:** You need Node.js, a SQL database and Prisma.

| Requirement | Version | Note |
|---|---|---|
| Node.js | TODO: [minimum version for this package] | The repository needs 20 or newer. CI tests on 20. Prisma has its own minimum. |
| `@prisma/client` | 5, 6 or 7 | Peer dependency: a package you install yourself. |
| Database | PostgreSQL | Tested on PostgreSQL 16. TODO: [status on MySQL, SQLite and SQL Server] |

```bash
node --version
npx prisma --version
```

### Common Mistakes

- Installing Prisma 8. It is not supported. Pin the version, as below.

### Advanced notes

The models use `Json` columns. Your database must support them in Prisma.

## Installation

**Simple explanation:** Install the packages, copy six models, create the tables.

```bash
npm install @prisma/client@6 @node-tenant/tenant-core @node-tenant/tenant-storage-prisma
npm install -D prisma@6
```

**What happened here?** `tenant-core` runs the tenant logic. This package saves the tenants.

Copy the tenant models into your `prisma/schema.prisma`. They are in `node_modules/@node-tenant/tenant-storage-prisma/schema.prisma`:

| Model | Table | What it stores |
|---|---|---|
| `Tenant` | `tenants` | One row per tenant: name, slug, status. |
| `TenantDomain` | `tenant_domains` | Custom domains, e.g. `acme.com` → Acme. |
| `AuditLog` | `audit_logs` | What happened to a tenant, e.g. "tenant.created". |
| `TenantOrganization` | `tenant_organizations` | Groups of tenants. |
| `TenantRelationship` | `tenant_relationships` | Links between two tenants. |
| `ResourceShare` | `resource_shares` | Data one tenant shares with another. |

Then create the tables:

```bash
npx prisma db push
```

**What happened here?** Prisma created the tenant tables in your database.

### Common Mistakes

- Copying only the `Tenant` model. All six are needed.
- Forgetting `npx prisma generate` after a schema change. `db push` runs it for you.

### Advanced notes

For production, use `npx prisma migrate dev` and `npx prisma migrate deploy` in place of `db push`.

## Quick Start

**Simple explanation:** Create a tenant, then read it back.

```js
import { tenant } from './tenant.js';

// Create a tenant, then read it by its slug
const acme = await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' });
console.log(acme.slug, acme.status);
console.log((await tenant.getTenant('acme')).name);
// Output:
// acme active
// Acme Corp
```

**What happened here?** Acme was saved in the `tenants` table. `getTenant` found it by its slug. `tenant.js` is in the [README](/docs/tenant-storage-prisma#setup).

A full Express app: [tenant-prisma: Quick Start](../tenant-prisma/getting-started.md#quick-start).

### Common Mistakes

- Passing the scoped client `db` to `createPrismaStorage()`. Pass the plain `prisma`.

### Advanced notes

Use `ensureTenant()` in start scripts. It does not fail when the tenant exists.
