# @node-tenant/tenant-storage-prisma

> Saves the list of tenants with Prisma. Use it together with [`@node-tenant/tenant-prisma`](../tenant-prisma).

## What it does

**Multi-tenancy** = one app serves many customers (tenants), and each customer's data stays separate.
Your app needs a list of its tenants. This package saves that list in your SQL database, through Prisma.

| Term | Meaning (one line) |
|---|---|
| **Tenant** | One customer of your app, e.g. "Acme Corp". |
| **Storage adapter** | The place where the list of tenants is saved. |
| **Tenant tables** | The tables this package uses: `tenants`, `tenant_domains`, `audit_logs`, and a few more. |

This package does not filter your app data. `@node-tenant/tenant-prisma` does that.

## Setup

Install the packages:

```bash
npm install @prisma/client @node-tenant/tenant-core @node-tenant/tenant-storage-prisma
npm install -D prisma
```

**What happened here?** `tenant-core` runs the tenant logic. This package saves the tenants.

Copy the tenant tables into your `prisma/schema.prisma`. They are in `node_modules/@node-tenant/tenant-storage-prisma/schema.prisma`:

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

```js
// tenant.js — your whole multi-tenant setup
import { createTenant } from '@node-tenant/tenant-core';
import { createPrismaStorage } from '@node-tenant/tenant-storage-prisma';
import { prisma } from './db.js';

export const tenant = createTenant({
  strategy: 'tenantId',                 // one database, a tenantId on every row
  resolver: 'subdomain',                // acme.localhost → tenant "acme"
  storage: createPrismaStorage(prisma), // the tenant list lives in the "tenants" table
});
```

**What happened here?** `createPrismaStorage(prisma)` saves tenants with your own Prisma client. `db.js` is shown in the [tenant-prisma README](../tenant-prisma#setup-express--prisma--postgresql).

## Add and read a tenant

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

**What happened here?** Acme was saved in the `tenants` table. `getTenant` found it by its slug.

A slug can be used only once:

```js
import { tenant } from './tenant.js';

// The same slug again — you get an error
try {
  await tenant.addTenant({ name: 'Acme again', slug: 'acme' });
} catch (err) {
  console.log(err.message);
}
// Output: [tenant-core] Tenant slug "acme" already exists
```

**What happened here?** The database refused a second "acme". This also holds when two requests arrive at the same time.

## Delete a tenant

```js
import { tenant } from './tenant.js';

// Delete Acme
await tenant.deleteTenant('acme');
console.log(await tenant.getTenant('acme'));
// Output: null
```

**What happened here?** The tenant row is gone. Its domains, relationships and shares were deleted with it. Its audit logs stay, so you keep the history.

To delete the tenant's app data too, use `{ deleteData: true }` with `@node-tenant/tenant-prisma` (see its README).

## Prisma 7

This package works on Prisma 5, 6 and 7. On Prisma 7, your `db.js` and `prisma.config.ts` change. See [Prisma 5, 6 and 7](../tenant-prisma#prisma-5-6-and-7). `tenant.js` stays the same.

## API

| Function | What it does |
|---|---|
| `createPrismaStorage(prisma)` | Returns a storage adapter for `createTenant({ storage })`. `prisma` = your `PrismaClient`. |

Errors you may see:

| Message | Why |
|---|---|
| `Tenant slug "x" already exists` | Another tenant has this slug. Starts with `[tenant-core]` when `addTenant` finds it first. |
| `Domain "x" already exists` | Another tenant has this domain. |

Tested on PostgreSQL 16.

## License

MIT
