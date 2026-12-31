# Concepts


This page explains the ideas that every node-tenant package shares.

**Terms**

| Term | Meaning |
|---|---|
| Tenant | One customer of your app, such as "Acme Corp". |
| Slug | The short name of a tenant, such as `acme`. |
| Strategy | How the data of tenants is kept apart. |
| Resolver | The function that finds the tenant of a request. |
| Context | The current tenant, remembered during one request. |
| Storage | Where the list of tenants is saved. |
| Adapter | The part that talks to your database. |

## Tenancy model and isolation

**Simple explanation:** Think of a building. Tenants can share one big room with name tags, have their own room, or have their own house. A strategy is that choice.

| Strategy | Building example | What it means | Good for |
|---|---|---|---|
| `tenantId` | One room, name tags | One database. Every record stores its tenant id. | Most apps |
| `schema` | Own room | One schema (a named group of tables) per tenant | PostgreSQL, SQL Server |
| `database` | Own house | One database per tenant, such as `tenant_acme` | Customers who need full separation |

**Not sure? Use `tenantId`.**

Not every database supports every strategy:

| Database | `tenantId` | `schema` | `database` |
|---|---|---|---|
| MongoDB | Yes | No | Yes |
| PostgreSQL | Yes | Yes | Yes |
| MySQL | Yes | No | Yes |
| SQL Server | Yes | Yes | Yes |

```js
import { createTenant } from '@node-tenant/tenant-core';
import { createMemoryAdapter } from '@node-tenant/tenant-core/testing';

const tenant = createTenant({ strategy: 'tenantId', adapter: createMemoryAdapter() });
await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' });
await tenant.addTenant({ name: 'Globex Inc', slug: 'globex' });

await tenant.runAsTenant('acme', () => tenant.db('users').insert({ name: 'Rahul' }));

console.log(await tenant.runAsTenant('acme', () => tenant.db('users').count()));
console.log(await tenant.runAsTenant('globex', () => tenant.db('users').count()));
// Output:
// 1
// 0
```

**What happened here?** Both tenants use the same `users` collection. Each one counts only its own records.

### Common Mistakes

- Expecting `tenant-core` to filter your own raw queries. It filters `tenant.db()`. For models, use [`tenant-mongoose`](/docs/tenant-mongoose) or [`tenant-prisma`](/docs/tenant-prisma).
- Choosing `database` for every small customer. Every database adds connections and migrations.

### Advanced notes

- `strategy` in `createTenant()` is only the default. `addTenant({ strategy: 'database' })` sets it for one tenant, so one app can mix strategies.
- The strategy is saved on the tenant. Changing the default later does not move existing tenants or their data.
- A schema or database name is built from the slug. Changing the slug of a `schema` or `database` tenant does **not** rename it. The tenant then points to a different name.

## Tenant slugs

**Simple explanation:** A slug is the short name of a tenant. It becomes part of database names, so the library checks it first.

Rules: only `a-z`, `0-9` and `_`. 1 to 50 characters. Each slug is used once.

```js
import { isValidTenantSlug } from '@node-tenant/tenant-core';

console.log(isValidTenantSlug('acme_corp'));
console.log(isValidTenantSlug('acme-corp'));
console.log(isValidTenantSlug('acme; DROP DATABASE'));
// Output:
// true
// false
// false
```

**What happened here?** Dashes, spaces and SQL characters fail. `addTenant()` throws `InvalidTenantSlugError` for them.

### Common Mistakes

- Using the company name as the slug. Turn "Acme Corp" into `acme` first.
- Using `_` in a slug with the subdomain resolver. Underscores are not valid in normal host names. Use letters and digits there.

### Advanced notes

Use `assertValidTenantSlug(slug)` in your own code before you build any database name. It returns the slug or throws.

## Tenant identification

**Simple explanation:** The resolver is a doorman. It looks at the request and answers: "this is for Acme."

| Resolver | Reads | Example |
|---|---|---|
| `'subdomain'` | First part of the host | `acme.myapp.com` |
| `'domain'` | Full host, saved in your tenant list | `www.acme.com` |
| `'path'` | One part of the URL | `/acme/users` |
| `'header'` (default) | The `x-tenant-id` header | `x-tenant-id: acme` |
| Your own function | Anything, such as a JWT | See below |

```js
import { createTenant } from '@node-tenant/tenant-core';
import { createMemoryAdapter } from '@node-tenant/tenant-core/testing';

const tenant = createTenant({ resolver: 'path', adapter: createMemoryAdapter() });
const acme = await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' });

const found = await tenant.resolver({ url: '/acme/users' });
console.log(found.tenantId === acme.id);
console.log(await tenant.resolver({ url: '/unknown/users' }));
// Output:
// true
// null
```

**What happened here?** The path resolver read `acme` from the URL. An unknown name gives `null`, and the middleware answers 401.

### Custom domains

Save the domain first. Then the `'domain'` resolver can find it.

```js
import { createTenant } from '@node-tenant/tenant-core';
import { createMemoryAdapter } from '@node-tenant/tenant-core/testing';

const tenant = createTenant({ resolver: 'domain', adapter: createMemoryAdapter() });
const acme = await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' });
await tenant.storage.createDomain({ tenantId: acme.id, domain: 'www.acme.com', isPrimary: true });

const found = await tenant.resolver({ hostname: 'www.acme.com' });
console.log(found.tenantId === acme.id);
// Output: true
```

**What happened here?** The library matched the full host with the saved domain.

Capital letters do not matter. Domains are saved in lower case, and the host is compared in lower case, without the port.

### JWT

There is no built-in JWT resolver. A JWT is a signed token that proves who the user is.
Your login middleware checks the token first. Then a small function reads the tenant from it.

<!-- run-only -->
```js
import { createTenant } from '@node-tenant/tenant-core';
import { createMemoryAdapter } from '@node-tenant/tenant-core/testing';

const tenant = createTenant({
  // req.user is set by YOUR login middleware, after it verified the JWT
  resolver: async (req) => (req.user?.tenantId ? { tenantId: req.user.tenantId } : null),
  adapter: createMemoryAdapter(),
});
const acme = await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' });

const found = await tenant.resolver({ user: { id: 'u1', tenantId: acme.id } });
console.log(found.tenantId === acme.id);
// Output: true
```

**What happened here?** The resolver returned the tenant id from the verified user. Add your login middleware **before** `tenant.middleware()`.

### Common Mistakes

- Returning a slug from your own resolver. `tenantId` must be the tenant's **id**. Look it up with `tenant.getTenant(slug)`.
- Reading a JWT without checking its signature. Anyone can write their own token.
- Trusting the header resolver for public traffic. A client can send any header. See [Security](production.md#security-and-data-isolation).
- Forgetting the tenant part in routes with `'path'`. The URL is not changed, so the route is `/:tenant/users`.

### Advanced notes

- `chainResolvers(a, b)` tries resolvers in order. The first match wins. See [Guides](guides.md#write-a-custom-resolver).
- The subdomain resolver takes the text before the first dot. For `www.myapp.com` it looks for a tenant called `www`.
- With Express behind a proxy, `req.hostname` follows the `trust proxy` setting.

## Tenant lifecycle

**Simple explanation:** A tenant is created, changed, paused and deleted. It is like renting a flat: move in, update the contract, move out.

```js
import { createTenant } from '@node-tenant/tenant-core';
import { createMemoryAdapter } from '@node-tenant/tenant-core/testing';

const tenant = createTenant({ adapter: createMemoryAdapter() });

// Create
const acme = await tenant.addTenant({ name: 'Acme Corp', slug: 'acme', config: { plan: 'free' } });
console.log(acme.status);

// Update
const updated = await tenant.manager.updateTenant(acme.id, { config: { plan: 'pro' } });
console.log(updated.config.plan);

// Pause: requests now get 403
await tenant.manager.updateTenant(acme.id, { status: 'suspended' });
console.log((await tenant.listTenants({ status: 'active' })).length);

// Delete the tenant and its data
await tenant.runAsTenant('acme', () => tenant.db('users').insert({ name: 'Rahul' }));
const result = await tenant.deleteTenant('acme', { deleteData: true });
console.log(result.deletedDocuments);
// Output:
// active
// pro
// 0
// 1
```

**What happened here?** We created Acme, changed its plan, paused it and deleted it with its one user.

> **Warning — deleting can drop a whole database.**
> For a `schema` or `database` tenant, `deleteTenant()` drops the tenant's schema or database. It does this **even without** `deleteData: true`. Take a backup first.

| Strategy | `deleteTenant(id)` | `deleteTenant(id, { deleteData: true })` |
|---|---|---|
| `tenantId` | Removes the tenant record. Data stays. | Removes the data, then the record. |
| `schema` / `database` | Removes the record and drops the schema or database | Same |

### Migrations

A migration is a file that changes your tables. The SQL adapters run `.sql` files, once per file.

```js
import { createTenant } from '@node-tenant/tenant-core';
import { createMysqlAdapter } from '@node-tenant/tenant-mysql';

const tenant = createTenant({
  strategy: 'database',
  adapter: createMysqlAdapter({
    connection: process.env.DATABASE_URL,
    migrationsFolder: './migrations',
  }),
});

await tenant.migrate('acme'); // one tenant
await tenant.migrateAll();    // every tenant
await tenant.close();
```

**What happened here?** Each file runs once per tenant database. New tenants are **not** migrated for you: call `tenant.migrate()` after `addTenant()`.

### Common Mistakes

- Expecting `deleteTenant(id)` to remove data with the `tenantId` strategy. Pass `{ deleteData: true }`.
- Expecting `ensureTenant()` to update a tenant. It returns the existing one unchanged.
- Adding a `config` value with `updateTenant()` and losing the others. `config` is replaced, not merged.

### Advanced notes

- If preparing the schema or database fails, `addTenant()` removes the new tenant record. `ensureTenant()` keeps it, and creates what is missing on the next call. Fix the problem and call the same function again.
- `deleteTenant()` of a `schema` or `database` tenant has three steps. It stops the tenant (status `inactive`), drops the schema or database, then removes the record. Requests get 403 and `runAsTenant()` throws `is being deleted`.
- If one of these steps fails, the tenant stays `inactive`. Call `deleteTenant()` again. To keep the tenant, set its status to `active` with `manager.updateTenant()`, but only if its data is still there.
- Stop background jobs of a tenant on your other servers before you delete it. With MongoDB, a write that is already running there can create the database again.
- Since 0.3.4, deleting a tenant that has its own schema or database (with a database adapter) needs `{ deleteData: true }`.
- Without a database adapter (tenant-prisma, `createConnectionPool`), nothing drops the schema or database for you. The slug then stays taken, so no new tenant reads the old data. Drop it, then call `tenant.manager.releaseSlug(slug)`.
- Stop queue jobs and schedulers of a tenant before you delete it. Code that was already running can write rows after the delete.
- `deleteTenant()` also removes the tenant's domains, shares and relationships. The audit log stays.
- With `deleteData`, data cleaners run first. If one fails, the tenant record stays and you can try again.
- MongoDB has no built-in migrations. `tenant.migrate()` prints a reminder there.
- `migrateAll()` runs one tenant after another and stops at the first error.

## The current tenant (context)

**Simple explanation:** The context is a name badge. The middleware gives it to the request. Every function can read it, so you never pass the tenant around.

```js
import { createTenant, TenantContextManager } from '@node-tenant/tenant-core';
import { createMemoryAdapter } from '@node-tenant/tenant-core/testing';

const tenant = createTenant({ adapter: createMemoryAdapter() });
await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' });

function greet() {
  return `Hello ${TenantContextManager.currentOrThrow().slug}`; // no parameter needed
}

console.log(await tenant.runAsTenant('acme', async () => greet()));
console.log(tenant.current());
// Output:
// Hello acme
// undefined
```

**What happened here?** Inside `runAsTenant()`, `greet()` found the tenant. Outside, there is no tenant.

In a request, the middleware does the same thing:

```js
import { TenantContextManager } from '@node-tenant/tenant-core';

// In any function, inside a request:
app.get('/whoami', (req, res) => {
  const current = TenantContextManager.currentOrThrow();
  res.json({ slug: current.slug });
});
// curl http://acme.localhost:3000/whoami
// Output: {"slug":"acme"}
```

**What happened here?** The middleware stored the tenant for this request. You read it without passing it around.

| Call | Without a tenant |
|---|---|
| `tenant.current()` | Returns `undefined` |
| `tenant.currentOrThrow()` | Throws |

The context has `id`, `slug`, `strategy`, `organizationId`, `config` and, for organization admins, `orgAdmin`.

### Common Mistakes

- Looking for `req.tenant`. The library does not set it. Use `tenant.current()`.
- Saving the tenant in a global variable. Two requests at once would mix their tenants.
- Reading the tenant at the top of a file. That code runs once at startup, before any request.

### Advanced notes

- The context uses `AsyncLocalStorage` from Node.js. It follows `await`, promises and timers. The middleware also keeps it for the events of the request, so upload middleware such as `multer` works.
- It does not cross processes, worker threads or queues. See [Background jobs](guides.md#background-jobs-and-queues).
- `config` is a snapshot from the start of the request.
