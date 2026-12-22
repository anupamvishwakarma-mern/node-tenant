# Troubleshooting, FAQ and upgrading


## Common errors

**Simple explanation:** Find your message, then try the fix.

| Message | Why | Fix |
|---|---|---|
| `{"error":"Tenant not found"}` (401) | No tenant for this address or header | Check the address. Check that the tenant exists. |
| `{"error":"Tenant is suspended"}` (403) | The tenant is paused | Set its status to `active`. |
| `No tenant context active` | The route is above the middleware, or `required: false` | Move the route, or use `tenant.current()`. |
| `No tenant context active` after a file upload (`multer`) | `tenant-core` before 0.3.1 | Update `tenant-core`. |
| `Cannot read properties of undefined (reading 'getTenant')` | `manager` is missing | Pass `manager: tenant.manager`. |
| The request never ends | `onNotFound` sends nothing | Send a response or call `next()`. |

See what the resolver finds:

```js
import { tenant } from './tenant.js';

app.get('/debug', async (req, res) => {
  res.json({ host: req.hostname, found: await tenant.resolver(req) });
});
```

**What happened here?** Put this route above the middleware. Remove it before you go live.

### Common Mistakes

- Opening `http://localhost:3000` with the subdomain resolver. Use `http://acme.localhost:3000`.

### Advanced notes

Two copies of `tenant-core` also give "No tenant context active". Check with `npm ls @node-tenant/tenant-core`.

## FAQ

**Simple explanation:** Short answers to common questions.

**Do I need this package?** Often not. `tenant.middleware()` from `tenant-core` does the same.

**Where is `req.tenant`?** Not set. [Add it yourself](guides.md#add-reqtenant).

**Express 4 or 5?** Both work.

**Can some pages work without a tenant?** Yes. Put them above the middleware, or use `required: false`:

```js
import { tenantMiddleware } from '@node-tenant/tenant-express';
import { tenant } from './tenant.js';

app.use(tenantMiddleware({ manager: tenant.manager, resolver: tenant.resolver, required: false }));
app.get('/', (req, res) => res.send(tenant.current() ? 'your dashboard' : 'our homepage'));
```

### Common Mistakes

- Using `required: false` for private pages. Check the tenant there yourself.

### Advanced notes

With `required: false`, a paused tenant still gets 403.

## Upgrading

**Simple explanation:** Update all `@node-tenant` packages at the same time. They must use the same `tenant-core`.

```bash
npm install @node-tenant/tenant-core@latest @node-tenant/tenant-express@latest
npm ls @node-tenant/tenant-core
```

The behaviour of this package did not change between 0.1.3 and 0.1.4. Only its `tenant-core` version did.

With `tenant-core` 0.3.1, the tenant stays known after file uploads (`multer`).

Slug rules and other changes in the core: [tenant-core: Upgrading](../tenant-core/troubleshooting.md#upgrading). Full history: [Changelog](/docs/changelog).

### Common Mistakes

- Updating only one package. You can end up with two copies of `tenant-core`, and the tenant gets lost between them.

### Advanced notes

In `0.x` versions, a minor update can change behaviour. Read the changelog before you update.

## Missing info / TODO list

- TODO: [minimum Node.js version for this package — `package.json` has no `engines` field]
- TODO: [status: stable or beta]
- TODO: [support email or link]
- TODO: [contributing guide — the repository has no `CONTRIBUTING.md`]
- TODO: [benchmark numbers]
- TODO: [public docs address]
