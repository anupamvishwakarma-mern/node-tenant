# API reference


The package has three entry points:

| Import from | What is inside |
|---|---|
| `@node-tenant/tenant-core` | Everything for your app |
| `@node-tenant/tenant-core/testing` | Memory adapter and shared test suites |
| `@node-tenant/tenant-core/sql` | Tools for writing a new SQL adapter |

## createTenant

**Simple explanation:** This is the main function. It returns one object, called `tenant` in these docs.

`createTenant(options)` → `TenantSetup`. All options are in [Configuration](configuration.md#createtenant-options).

It throws when `adapter` and `storage` are both missing, when the resolver name is unknown, or when the adapter does not support the strategy (`UnsupportedStrategyError`).

```js
import { createTenant } from '@node-tenant/tenant-core';
import { createMemoryAdapter } from '@node-tenant/tenant-core/testing';

const tenant = createTenant({ adapter: createMemoryAdapter() });
const first = await tenant.ensureTenant({ name: 'Acme Corp', slug: 'acme' });
const second = await tenant.ensureTenant({ name: 'Acme Corp', slug: 'acme' });
console.log(first.id === second.id);
// Output: true
```

**What happened here?** The second call found the existing tenant and returned it.

| Member | Returns | Errors and notes |
|---|---|---|
| `tenant.middleware(options?)` | Express / Connect middleware | Answers 401 / 403. [Options](configuration.md#middleware-options) |
| `tenant.addTenant({ name, slug, strategy?, status?, config?, organizationId?, metadata? })` | `Promise<Tenant>` | `InvalidTenantSlugError`, duplicate slug, `OrganizationNotFoundError` |
| `tenant.ensureTenant(input)` | `Promise<Tenant>` | Returns the existing tenant if the slug exists |
| `tenant.getTenant(idOrSlug)` | `Promise<Tenant \| null>` | — |
| `tenant.listTenants(filter?)` | `Promise<Tenant[]>` | Example filter: `{ status: 'active' }` |
| `tenant.deleteTenant(idOrSlug, { deleteData?, releaseSlug? })` | `Promise<{ tenantId, deletedDocuments }>` | Throws if not found. 0.3.4+: dropping a database needs `deleteData: true`. [More](concepts.md#tenant-lifecycle) |
| `tenant.runAsTenant(idOrSlug, fn)` | `Promise` with the result of `fn` | Throws if not found. Does not check the status |
| `tenant.current()` | `TenantContext \| undefined` | — |
| `tenant.currentOrThrow()` | `TenantContext` | Throws without a tenant |
| `tenant.db(collection)` | `TenantCollection` | Needs `adapter`. [Data API](#data-api) |
| `tenant.migrate(idOrSlug, folder?)` | `Promise<void>` | Throws if not found or without `adapter` / `database` |
| `tenant.migrateAll(folder?)` | `Promise<void>` | Same |
| `tenant.close()` | `Promise<void>` | Closes the adapter's connections |
| `tenant.listMyTenants(userId, organizationId?)` | `Promise<MyTenant[]>` | Needs `orgAccess` |
| `tenant.switchTenant(userId, idOrSlug, { currentToken?, ip? })` | `Promise<{ token, tenant, organizationId, expiresAt }>` | Needs `orgAccess`. `OrgAccessDeniedError` |
| `tenant.verifySwitch({ userId, token, ip? })` | `Promise<{ ok, ... }>` | Needs `orgAccess`. Returns `ok: false` with `status` and `reason` |
| `tenant.orgAdminMiddleware({ getUserId, getSwitchToken, getIp?, stripHeaders? })` | Middleware | Needs `orgAccess` |
| `tenant.manager` | `TenantManager` | [TenantManager](#tenantmanager) |
| `tenant.resolver`, `tenant.storage`, `tenant.adapter`, `tenant.strategy` | The wired parts | `adapter` can be `undefined` |

### Common Mistakes

- Using `ensureTenant()` for sign-up. Two companies with the same slug would share one tenant. Use `addTenant()` there.

### Advanced notes

`ensureTenant()` is safe when several servers start together. All calls return the same tenant. It also creates a missing schema or database.

## Data API

**Simple explanation:** `tenant.db('users')` gives you six functions. They work the same on every database.

| Method | Returns |
|---|---|
| `insert(doc)` | The saved document with a new `id` |
| `find(filter?, { limit?, sort? })` | A list, oldest first by default. `sort` takes `1` or `-1` and `limit` a number from 0, else it throws (0.3.3+) |
| `findOne(filter)` | One document or `null` |
| `update(filter, patch)` | How many documents matched |
| `delete(filter)` | How many were deleted. Without a filter it throws (tenant-core 0.3.3+) |
| `count(filter?)` | A number |

```js
import { createTenant } from '@node-tenant/tenant-core';
import { createMemoryAdapter } from '@node-tenant/tenant-core/testing';

const tenant = createTenant({ adapter: createMemoryAdapter() });
await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' });

await tenant.runAsTenant('acme', async () => {
  const users = tenant.db('users');
  await users.insert({ name: 'Rahul', age: 31 });
  await users.insert({ name: 'Priya', age: 28 });

  const youngest = await users.find({}, { sort: { age: 1 }, limit: 1 });
  console.log(youngest[0].name);
  console.log(await users.update({ name: 'Rahul' }, { age: 32 }));
  console.log(await users.delete({ name: 'Priya' }));
  console.log(await users.count());
});
// Output:
// Priya
// 1
// 1
// 1
```

**What happened here?** Every call used Acme, the current tenant.

Errors: no current tenant, an invalid collection or field name, or a reserved name such as `tenantId`.

### Common Mistakes

- Filtering with the wrong type. `{ age: 28 }` and `{ age: '28' }` are different.
- Calling `delete({})` by accident. It deletes all documents of the current tenant in that collection.
- Passing your own `id` to `insert()`. The library creates it.

### Advanced notes

- `null` in a filter matches a missing field and a stored `null`.
- `undefined` in a filter matches nothing. So a missing variable in `delete({ email })` deletes no rows.
- `update()` merges the top-level fields only.
- SQL adapters store each document as JSON in a table they create.

## TenantManager

**Simple explanation:** The manager holds the full list of actions. `createTenant()` builds it for you as `tenant.manager`.

`new TenantManager({ storage, database?, dataCleaners?, auditEnabled? })`

| Method | Returns | Errors |
|---|---|---|
| `createTenant(data)` | `Promise<Tenant>` | Invalid or duplicate slug, `OrganizationNotFoundError` |
| `updateTenant(id, data)` | `Promise<Tenant>` | Invalid slug, `TenantInOtherOrganizationError`, a new slug for a tenant with its own database or schema, another `strategy`, an unknown `status` (0.3.3+) |
| `deleteTenant(id, { deleteData?, releaseSlug? })` | `Promise<{ tenantId, deletedDocuments }>` | Not found, or a database would be dropped without `deleteData` |
| `releaseSlug(slug)` | `Promise<void>` | 0.3.4+. Frees the slug of a deleted `schema` / `database` tenant |
| `getTenant(id)`, `getTenantBySlug(slug)` | `Promise<Tenant \| null>` | — |
| `listTenants(filter?)` | `Promise<Tenant[]>` | — |
| `current`, `currentOrThrow()` | The current context | `currentOrThrow()` throws without a tenant |
| `runAsTenant(idOrSlug, fn)` | `Promise` with the result of `fn` | Not found |
| `createOrganization({ name, slug, metadata? })` | `Promise<Organization>` | `InvalidOrganizationSlugError`, `OrganizationSlugTakenError` |
| `getOrganization(id)`, `getOrganizationBySlug(slug)` | `Promise<Organization \| null>` | — |
| `updateOrganization(id, data)` | `Promise<Organization>` | `OrganizationNotFoundError`, slug errors |
| `deleteOrganization(id, { detachTenants? })` | `Promise<void>` | `OrganizationNotEmptyError`, `OrganizationNotFoundError` |
| `listOrganizations()` | `Promise<Organization[]>` | — |
| `getTenantsForOrg(organizationId)` | `Promise<Tenant[]>` | `OrganizationNotFoundError` |
| `attachTenant(tenantId, organizationId)` | `Promise<Tenant>` | `TenantInOtherOrganizationError`, not found |
| `detachTenant(tenantId)` | `Promise<Tenant>` | Not found |
| `createRelationship(sourceId, targetId, type, metadata?)` | `Promise<TenantRelationship>` | — |
| `getRelationships(tenantId)` | `Promise<TenantRelationship[]>` | — |
| `deleteRelationship(id)` | `Promise<void>` | — |
| `shareResource({ resourceType, resourceId, ownerTenantId, targetTenantId, permission, expiresAt?, metadata? })` | `Promise<ResourceShare>` | — |
| `unshareResource(shareId)` | `Promise<void>` | — |
| `getShares(filter)` | `Promise<ResourceShare[]>` | — |
| `canAccessResource({ tenantId, resourceType, resourceId, required })` | `Promise<boolean>` | — |
| `migrateTenant(id, folder?)`, `migrateAll(folder?)` | `Promise<void>` | No database adapter |
| `seedTenant(id, seedFn?)` | `Promise<void>` | No database adapter. Not supported with `adapter` |
| `use(plugin)`, `on(event, listener)` | The manager | — |
| `emit(event, payload)`, `notifyResolved(ctx)`, `notifySwitched(from, to)` | For framework authors | — |

```js
import { createTenant } from '@node-tenant/tenant-core';
import { createMemoryAdapter } from '@node-tenant/tenant-core/testing';

const tenant = createTenant({ adapter: createMemoryAdapter() });
const acme = await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' });
const globex = await tenant.addTenant({ name: 'Globex Inc', slug: 'globex' });

await tenant.manager.createRelationship(acme.id, globex.id, 'partner');
const links = await tenant.manager.getRelationships(acme.id);
console.log(links.map((link) => link.type));
// Output: [ 'partner' ]
```

**What happened here?** We saved that Acme and Globex are partners. It gives no data access.

Relationship types: `organization`, `collaboration`, `partner`, `marketplace`, `support`.

### Common Mistakes

- Passing a slug to `manager.deleteTenant()` or `manager.updateTenant()`. They need the **id**. `tenant.deleteTenant()` accepts both.

### Advanced notes

`seedTenant()` works only with a manual `database`. With `adapter`, use `runAsTenant()` and `tenant.db()`.

## Context, resolvers and middleware

**Simple explanation:** These are the building blocks behind `createTenant()`. Use them when you wire things yourself.

| Function | Returns | Note |
|---|---|---|
| `TenantContextManager.current()` | `TenantContext \| undefined` | — |
| `TenantContextManager.currentOrThrow()` | `TenantContext` | Throws without a tenant |
| `TenantContextManager.run(context, fn)` | The result of `fn` | Runs `fn` with this context. Checks nothing |
| `subdomainResolver(storage, { baseDomain? })` | A resolver | Text before the first dot. With `baseDomain` (0.3.3+), only `<slug>.<baseDomain>` |
| `domainResolver(storage)` | A resolver | Needs `storage.createDomain()` |
| `pathResolver(storage, position = 1)` | A resolver | — |
| `headerResolver(storage, headerName = 'x-tenant-id')` | A resolver | Accepts an id or a slug |
| `chainResolvers(...resolvers)` | A resolver | First match wins |
| `createHttpTenantMiddleware(manager, resolver, options?)` | Middleware | Same as `tenant.middleware()` |
| `tenantCacheKey(...parts)` | `string` | Throws without a tenant, and for objects, `null` or `undefined` (0.3.3+). `:` inside a part becomes `%3A` |

<!-- run-only -->
```js
import { TenantContextManager, tenantCacheKey } from '@node-tenant/tenant-core';

const context = { id: 't1', slug: 'acme', strategy: 'tenantId', config: {} };
console.log(TenantContextManager.run(context, () => tenantCacheKey('user', 42)));
// Output: tenant:t1:user:42
```

**What happened here?** We set a context by hand and built a cache key in it.

### Common Mistakes

- Using `TenantContextManager.run()` with data from a request. It trusts you. Use `runAsTenant()`, which looks the tenant up.

### Advanced notes

`run()` ends when `fn` returns. Await your work inside `fn`, especially lazy queries.

## Slugs, permissions and data cleaners

**Simple explanation:** Small helpers for checks and cleanup.

| Function or constant | Returns | Note |
|---|---|---|
| `isValidTenantSlug(slug)` | `boolean` | — |
| `assertValidTenantSlug(slug)` | The slug | Throws `InvalidTenantSlugError` |
| `assertValidOrganizationSlug(slug)` | The slug | Throws `InvalidOrganizationSlugError` |
| `TENANT_SLUG_PATTERN`, `TENANT_SLUG_MAX_LENGTH` | `/^[a-z0-9_]+$/`, `50` | — |
| `PermissionEngine.satisfies(granted, required)` | `boolean` | `owner` ≥ `admin` ≥ `write` ≥ `read` |
| `PermissionEngine.canAccess(storage, options)` | `Promise<boolean>` | Same as `canAccessResource()` |
| `PermissionEngine.registerResource({ type, description? })` | — | A list for your own use. Not checked |
| `PermissionEngine.getRegisteredResources()` | The list | — |
| `isShareExpired(share, now?)` | `boolean` | — |
| `registerTenantDataCleaner(fn)` | A function that removes it | Runs on `deleteTenant(..., { deleteData: true })` |
| `getTenantDataCleaners()` | The list | — |

```js
import { createTenant, registerTenantDataCleaner } from '@node-tenant/tenant-core';
import { createMemoryAdapter } from '@node-tenant/tenant-core/testing';

registerTenantDataCleaner(async (deleted) => {
  console.log(`delete the files of ${deleted.slug}`);
  return 3; // how many items you removed
});

const tenant = createTenant({ adapter: createMemoryAdapter() });
await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' });
console.log((await tenant.deleteTenant('acme', { deleteData: true })).deletedDocuments);
// Output:
// delete the files of acme
// 3
```

**What happened here?** Your cleaner ran before the tenant was removed. Its number was added to the total.

### Common Mistakes

- Expecting cleaners to run without `deleteData: true`.

### Advanced notes

Cleaners are global: every `TenantManager` in the process uses them. `TenantManager` also takes `dataCleaners` for one manager only.

## Events

**Simple explanation:** Listen with `tenant.manager.on(name, listener)`.

| Event | Payload |
|---|---|
| `tenant.created`, `tenant.updated` | `Tenant` |
| `tenant.deleted` | `{ tenantId }` |
| `tenant.resolved` | `TenantContext` |
| `tenant.switched` | `{ from, to }` |
| `tenant.shared` | `ResourceShare` |
| `tenant.unshared` | `{ shareId }` |
| `tenant.relationship.created` | `TenantRelationship` |
| `tenant.relationship.deleted` | `{ relationshipId }` |
| `organization.created`, `organization.updated` | `Organization` |
| `organization.deleted` | `{ organizationId }` |
| `organization.tenant.attached`, `organization.tenant.detached` | `{ organizationId, tenantId }` |
| `organization.tenant.switched` | `{ userId, organizationId, fromTenantId, toTenantId }` |
| `organization.access.denied` | `{ userId, organizationId, tenantId, reason }` |

Plugin hooks: `onInstall`, `onTenantCreate`, `onTenantUpdate`, `onTenantDelete`, `onTenantResolved`, `onTenantSwitch`.

Since 0.3.3 a hook that fails after a change (`onTenantCreate`, `onTenantUpdate`, `onTenantDelete`) is logged and the call succeeds, because the change is already saved. The tenant context is frozen: code can't change `current().id`.

```js
import { TenantEventEmitter } from '@node-tenant/tenant-core';

const events = new TenantEventEmitter();
events.once('tenant.deleted', ({ tenantId }) => console.log('gone:', tenantId));
events.emit('tenant.deleted', { tenantId: 't1' });
events.emit('tenant.deleted', { tenantId: 't2' });
// Output: gone: t1
```

**What happened here?** `once()` listened one time. The class also has `on()`, `off()` and `emit()`.

### Common Mistakes

- Expecting `runAsTenant()` to be silent. Each call fires `tenant.switched`.

### Advanced notes

`TenantManager` has `on()` but no `off()` or `once()`.

## Errors

**Simple explanation:** Special errors have their own class. Check them with `instanceof`.

| Class | When | Extra fields |
|---|---|---|
| `InvalidTenantSlugError` | The slug breaks the rules | `slug` |
| `UnsupportedStrategyError` | The adapter cannot run this strategy | — |
| `OrganizationNotFoundError` | Unknown organization | `organizationId` |
| `OrganizationNotEmptyError` | It still has tenants | `organizationId`, `tenantIds` |
| `TenantInOtherOrganizationError` | Detach the tenant first | `tenantId`, `organizationId` |
| `InvalidOrganizationSlugError` | The slug breaks the rules | `slug` |
| `OrganizationSlugTakenError` | The slug is used | `slug` |
| `OrgAccessDeniedError` | A switch is not allowed | `reason`, `status` (401 or 403) |

```js
import { createTenant, InvalidTenantSlugError } from '@node-tenant/tenant-core';
import { createMemoryAdapter } from '@node-tenant/tenant-core/testing';

const tenant = createTenant({ adapter: createMemoryAdapter() });
try {
  await tenant.addTenant({ name: 'Acme Corp', slug: 'acme-corp' });
} catch (err) {
  console.log(err instanceof InvalidTenantSlugError, err.slug);
}
// Output: true acme-corp
```

**What happened here?** The dash is not allowed, so nothing was saved.

### Common Mistakes

- Looking for special classes for "tenant not found" and "slug already exists". Both are a normal `Error`.

### Advanced notes

Do not send `OrgAccessDeniedError.reason` to the client. It can show which tenants exist.

## Interfaces

**Simple explanation:** An interface is a list of functions you must write. You need these only for your own storage or adapter.

**`StorageAdapter`**

| Group | Methods |
|---|---|
| Tenants | `createTenant`, `getTenant`, `getTenantBySlug`, `updateTenant`, `deleteTenant`, `listTenants`, and optional `claimOrganization(tenantId, organizationId)` (0.3.3+) |
| Organizations | `createOrganization`, `getOrganization`, `updateOrganization`, `deleteOrganization`, `listOrganizations` |
| Domains | `createDomain`, `getDomainByHost`, `deleteDomain` |
| Relationships | `createRelationship`, `getRelationships`, `deleteRelationship` |
| Shares | `createResourceShare`, `getResourceShares`, `deleteResourceShare` |
| Audit | `createAuditLog`, `listAuditLogs` |

**`TenantDBAdapter`**

| Member | Purpose |
|---|---|
| `name`, `displayName`, `packageName` | Names for messages |
| `capabilities`, `unsupportedReason?` | What the database can do |
| `storage` | A `StorageAdapter` |
| `scope(query, tenantId)` | Adds the tenant to a native query. Throws if the query has another tenant (`scopeFilter()` does this for your own adapter) |
| `switchTo(tenant)` | The native connection for a tenant |
| `provision(tenant)`, `deprovision(tenant)` | Create or drop a schema or database |
| `collection(name, getContext)` | The data API |
| `deleteTenantData(tenant)` | Deletes shared data, returns the number |
| `migrate(tenant, folder?)`, `migrateAll(folder?)` | Migrations |
| `close()` | Closes connections |

**`DatabaseAdapter`** (manual wiring): `createTenantDatabase`, `deleteTenantDatabase`, `switchTenant`, `migrateTenant`, `migrateAll`, `seedTenant`.

```ts
import type { TenantResolverFn } from '@node-tenant/tenant-core';

type MyRequest = { user?: { tenantId: string } };

export const jwtResolver: TenantResolverFn<MyRequest> = (req) =>
  req.user ? { tenantId: req.user.tenantId } : null;
```

**What happened here?** TypeScript now checks that your resolver returns the right shape.

Other types you can import: `Tenant`, `TenantContext`, `TenantStrategy`, `TenantStatus`, `Organization`, `ResourceShare`, `AuditLog`, `Permission`, `TenantPlugin`, `CreateTenantOptions`, `TenantSetup`, `TenantCollection`.

### Common Mistakes

- Skipping the organization or audit methods. The library calls them.

### Advanced notes

Helpers for adapter authors:

| Function or constant | Purpose |
|---|---|
| `isTenantDBAdapter(value)` | Is this an adapter? |
| `assertAdapterSupports(adapter, strategy)` | Throws `UnsupportedStrategyError` |
| `assertCollectionName(name)`, `assertFieldName(name)` | Check names |
| `prefixControlTables(statements, prefix)` (`/sql`) | 0.3.4+. Puts `tablePrefix` in front of the control tables in a dialect's DDL |
| `matchesFilter(doc, filter)`, `compareValues(a, b)` | Filter and sort rules |
| `assertFindOptions(options)` | 0.3.3+. Throws for a `sort` other than `1` / `-1` or a `limit` below 0 |
| `guardStorage(storage)` | 0.3.3+. Wraps your own `StorageAdapter`: ids and filter values that are not non-empty text never reach it |
| `ADAPTER_PACKAGES` | The adapters shown in the setup error |
| `createOrgAccess(manager, options, extra?)`, `assertOrgAccessOptions(options)` | Organization switching without `createTenant()` |
| `FORGEABLE_TENANT_HEADERS` | Headers that `orgAdminMiddleware()` deletes |

## Testing and SQL entry points

**Simple explanation:** The `testing` part helps you test. The `sql` part helps you build a SQL adapter.

| Import | From | Purpose |
|---|---|---|
| `createMemoryAdapter({ capabilities?, displayName?, unsupportedReason? })` | `/testing` | An adapter that keeps data in memory |
| `defineAdapterContractTests(testApi, options)` | `/testing` | Shared tests for an adapter |
| `defineOrganizationContractTests(testApi, options)` | `/testing` | Organization tests for a storage |
| `createSqlAdapter(dialect, { dbPrefix?, migrationsFolder? })` | `/sql` | Turns a `SqlDialect` into an adapter |
| `assertSafeSqlName(name)` | `/sql` | Checks a schema or database name |
| `SQL_CONTROL_TABLES` | `/sql` | Reserved table names |

```js
import { assertSafeSqlName } from '@node-tenant/tenant-core/sql';

console.log(assertSafeSqlName('tenant_acme'));
// Output: tenant_acme
```

**What happened here?** The name is safe, so you get it back. An unsafe name throws.

### Common Mistakes

- Importing `createMemoryAdapter` from the main entry. It is in `/testing`.

### Advanced notes

`/testing` also exports `assertCollectionName`, `assertFieldName`, `matchesFilter` and `compareValues`. They are the same functions as in the main entry.
