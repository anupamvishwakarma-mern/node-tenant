# Production: security, testing, performance


## Security and data isolation

**Simple explanation:** The address says which tenant. Only your login says who the user is. Check that both fit.

<!-- serve -->
```js
import express from 'express';
import { createTenant } from '@node-tenant/tenant-core';
import { createMemoryAdapter } from '@node-tenant/tenant-core/testing';
import { getCurrentTenant, tenantMiddleware } from '@node-tenant/tenant-express';

const { manager, resolver, addTenant } = createTenant({ resolver: 'subdomain', adapter: createMemoryAdapter() });
const acme = await addTenant({ name: 'Acme Corp', slug: 'acme' });
await addTenant({ name: 'Globex Inc', slug: 'globex' });

const app = express();
app.use((req, res, next) => {
  req.user = { id: 'rahul', tenantId: acme.id }; // YOUR login does this
  next();
});
app.use(tenantMiddleware({ manager, resolver }));
app.use((req, res, next) => {
  if (req.user.tenantId !== getCurrentTenant().id) return res.status(403).json({ error: 'Not your company' });
  next();
});
app.get('/orders', (req, res) => res.json({ orders: [] }));

app.listen(3000, () => console.log('ready'));
```

<!-- curl -->
```bash
curl -s http://acme.localhost:3000/orders
# Output: {"orders":[]}

curl -s http://globex.localhost:3000/orders
# Output: {"error":"Not your company"}
```

**What happened here?** Rahul works at Acme. He may open Acme, not Globex.

Checklist:

- [ ] Check that the user belongs to the tenant.
- [ ] Use the header resolver only behind a gateway that overwrites the header.
- [ ] Set `trust proxy` to your real proxy, not to `true`.
- [ ] Protect routes that create or delete tenants.
- [ ] Set cookies without a `domain`, so `acme.myapp.com` and `globex.myapp.com` do not share them.

### Common Mistakes

- Reading the tenant id from `req.body` or `req.query`. A client can send any id.

### Advanced notes

More points: [tenant-core: Security](../tenant-core/production.md#security-and-data-isolation).

## Testing guide

**Simple explanation:** Start the app on a free port and send two requests, one for each tenant.

```bash
npm install -D vitest
```

```js
// app.test.js
import { expect, it } from 'vitest';
import express from 'express';
import { createTenant } from '@node-tenant/tenant-core';
import { createMemoryAdapter } from '@node-tenant/tenant-core/testing';
import { getCurrentTenant, tenantMiddleware } from '@node-tenant/tenant-express';

it('finds the tenant', async () => {
  const tenant = createTenant({ resolver: 'header', adapter: createMemoryAdapter() });
  await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' });

  const app = express();
  app.use(tenantMiddleware({ manager: tenant.manager, resolver: tenant.resolver }));
  app.get('/me', (req, res) => res.send(getCurrentTenant().slug));

  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', () => resolve(undefined)));
  const url = `http://127.0.0.1:${server.address()['port']}/me`;

  const known = await fetch(url, { headers: { 'x-tenant-id': 'acme' } });
  expect(await known.text()).toBe('acme');
  expect((await fetch(url)).status).toBe(401);
  server.close();
});
```

```bash
npx vitest run
```

**What happened here?** The test checks the good case and the 401.

### Common Mistakes

- Testing subdomains with `fetch()` to `127.0.0.1`. There is no subdomain. Use the header resolver in tests.

### Advanced notes

The middleware is thin. Put most isolation tests on your data. See your database package's testing guide.

## Performance and limits

**Simple explanation:** Every request looks up the tenant in your database. Skip it where no tenant is needed.

```js
import express from 'express';
import { tenantMiddleware } from '@node-tenant/tenant-express';
import { tenant } from './tenant.js';

app.use('/static', express.static('public')); // files: no tenant lookup
app.use(tenantMiddleware({ manager: tenant.manager, resolver: tenant.resolver }));
```

**What happened here?** Images and scripts do not cost a database read.

TODO: [benchmark numbers — the repository has none]

### Common Mistakes

- Using both `tenant.middleware()` and `tenantMiddleware()`. That doubles the reads.

### Advanced notes

- Reads per request and a cache example: [tenant-core: Performance](../tenant-core/production.md#performance-and-limits).
- Plugins with `onTenantResolved` run on every request, and the request waits for them.
