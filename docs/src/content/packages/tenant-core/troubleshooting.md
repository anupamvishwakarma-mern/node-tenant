# Troubleshooting, FAQ and upgrading


## Common errors

**Simple explanation:** Find your message in the table. Then try the fix.

| Message | Why | Fix |
|---|---|---|
| `{"error":"Tenant not found"}` (401) | The resolver found no tenant | Check the address or header. Check that the tenant exists. |
| `{"error":"Tenant is suspended"}` (403) | The tenant is paused | `tenant.manager.updateTenant(id, { status: 'active' })` |
| `Deleting "..." drops its database with all data` | 0.3.4+ asks you to confirm | `deleteTenant(id, { deleteData: true })` |
| `slug "..." already exists: it belonged to a deleted tenant` | Its schema / database may still hold data | Drop it, then `tenant.manager.releaseSlug(slug)` |
| `Tenant "..." is being deleted` | `deleteTenant()` started and did not finish | Call `deleteTenant()` again. |
| `is not a tenant's. Use another slug or dbPrefix.` | `dbPrefix` + slug is the name of the main database, or of a system database | Choose another slug or `dbPrefix`. |
| `No tenant context active` | The code runs without a tenant | Put the route after `tenant.middleware()`, or use `tenant.runAsTenant()`. |
| `createTenant() needs an adapter (recommended) or a storage` | No database was given | Install a database package and pass its adapter. |
| `adapter is not a TenantDBAdapter` | You passed a storage as `adapter` | Use `storage: mongooseStorage()`. |
| `tenant.db() needs adapter` | Only `storage` was given | Pass an `adapter`. |
| `does not support the 'schema' strategy` | Your database has no schemas | Use `'tenantId'` or `'database'`. |
| `Invalid tenant slug` | The slug has a dash, space or capital letter | Use `a-z`, `0-9` and `_`. |
| `Tenant slug "acme" already exists` | The slug is used | Pick another one, or use `ensureTenant()`. |
| `"tenantId" is reserved` | You used `tenantId` in `tenant.db()` | Remove it. The adapter sets it. |
| `Invalid collection name` | Capital letters or dashes | Use a name such as `user_notes`. |
| `orgAccess.secret must be a string of at least 32 characters` | The secret is short or missing | Set a longer one. |

Find out what the library sees:

```js
import { tenant } from './tenant.js';

app.get('/debug', async (req, res) => {
  res.json({ host: req.hostname, found: await tenant.resolver(req) });
});
```

**What happened here?** The route shows the host and the resolver's answer. Put it **before** `tenant.middleware()`, and remove it before you go live.

### Common Mistakes

- Testing `http://localhost:3000` with the subdomain resolver. Use `http://acme.localhost:3000`.
- Sending `X-Tenant-ID` while `resolver` is `'subdomain'`. Only one of them is used.

### Advanced notes

The tenant is lost in the middle of a request? Check for two copies of the package:

```bash
npm ls @node-tenant/tenant-core
```

Each copy has its own context. Update all `@node-tenant` packages together. Old callback libraries can also lose the context. Wrap their callback with `AsyncResource.bind()` from `node:async_hooks`.

## FAQ

**Simple explanation:** Short answers to common questions.

**Do I need `tenant-express`?** No. `tenant.middleware()` works with Express already.

**Where is `req.tenant`?** It does not exist. Use `tenant.current()`. You can set it yourself:

```js
import { tenant } from './tenant.js';

app.use(tenant.middleware());
app.use((req, res, next) => {
  req.tenant = tenant.current();
  next();
});
```

**Can I change the strategy later?** Yes for new tenants. Existing tenants and their data are not moved. You must move that data yourself.

**Does it handle login?** No. Your app handles users and login.

**Can one user belong to many tenants?** Yes, in your own user table. The library does not store users.

**Does it work without Express?** Yes, with `node:http` and Connect-style frameworks. For anything else, call `tenant.resolver(req)` and then `tenant.runAsTenant()`. Check the tenant's status yourself in that case.

### Common Mistakes

- Setting `req.tenant` and changing it later. Queries use the context, not `req.tenant`.

### Advanced notes

NestJS, Next.js and Fastify packages are in the repository, but they are not on npm. They are not ready for use.

## Upgrading

**Simple explanation:** Update all `@node-tenant` packages at the same time. They must use the same `tenant-core`.

```bash
npm install @node-tenant/tenant-core@latest @node-tenant/tenant-mongodb@latest
npm ls @node-tenant/tenant-core
```

**From 0.3.0 to 0.3.1**

| What is better | What to do |
|---|---|
| Deleting a tenant removes its domains, shares and relationships | This works for new deletes. Clean up tenants you deleted earlier with `storage.deleteDomain(id)` and `manager.unshareResource(id)` |
| Domains are saved in lower case | Save a domain again if you saved it with capital letters |
| `deleteTenant()` stops a `schema` or `database` tenant first. If it fails, the tenant stays `inactive` | Call it again |
| A `schema` or `database` tenant can never use the main schema or database, or one of the server's own | Nothing |
| `migrate()` on several servers runs each file once | Nothing |
| `adapter.scope()` throws when the filter names another tenant | Remove the tenant from the filter |
| Share checks compare resource ids exactly, also on MySQL | Use the same spelling (case and accents) when you share and when you check |
| `ensureTenant()` works when several servers start together | Remove your own retry code, if you have any |
| `/acme?page=2` works with the path resolver | Nothing |
| The tenant stays known after upload middleware such as `multer` | Remove your own workaround, if you have any |

**From 0.2 to 0.3**

| Change | What to do |
|---|---|
| `deleteOrganization(id)` refuses when tenants remain | Pass `{ detachTenants: true }`, or delete the tenants first |
| Unknown organization ids throw `OrganizationNotFoundError` | Handle the error |
| Organization slugs follow the tenant slug rules and are unique | Rename slugs such as `acme-group` to `acme_group` |

**From 0.1 to 0.2**

| Change | What to do |
|---|---|
| Tenant slugs are checked | Slugs with dashes or capital letters are refused on create and update |
| `createTenant()` is new | Optional. `TenantManager` still works |

Full history: [Changelog](/docs/changelog).

### Common Mistakes

- Updating only `tenant-core`. In `0.x`, `^0.2.0` does not accept `0.3.0`. You can end up with two copies.

### Advanced notes

In `0.x` versions, a minor update can change behaviour. Read the changelog before you update.

## Missing info / TODO list

- TODO: [minimum Node.js version for this package — `package.json` has no `engines` field]
- TODO: [status: stable or beta]
- TODO: [support email or link]
- TODO: [contributing guide — the repository has no `CONTRIBUTING.md`]
- TODO: [benchmark numbers]
- TODO: [public docs address]
