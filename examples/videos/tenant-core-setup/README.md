# tenant-core demo

The demo from the tenant-core video. It shows every tenant-core feature, and everything runs in memory, so you don't need a database.

```bash
npm install
npm start          # Express app on http://localhost:3000
npm test           # 5 tests
```

| File | Feature | Run |
|---|---|---|
| `tenant.js` | `createTenant()`: adapter, strategy, resolver | |
| `app.js`, `server.js` | Express, `tenant.middleware()`, `tenant.current()`, `tenant.db()` | `npm start` |
| `strategy-check.js` | A strategy the database can't run fails at startup | `node strategy-check.js` |
| `resolvers.js` | Your own resolver + `chainResolvers()` | `node resolvers.js` |
| `slugs.js` | `isValidTenantSlug()`, `InvalidTenantSlugError` | `node slugs.js` |
| `lifecycle.js` | `addTenant`, `ensureTenant`, `updateTenant`, `listTenants`, `deleteTenant({ deleteData })` | `node lifecycle.js` |
| `cron.js` | `runAsTenant()`, `tenantCacheKey()` | `node cron.js` |
| `events.js` | Events, plugins, audit log | `node events.js` |
| `orgs.js` | Organizations | `node orgs.js` |
| `org-admin.js` | Organization admin switching (`orgAccess`) | `SWITCH_SECRET=<32+ characters> node org-admin.js` |
| `sharing.js` | Relationships and resource sharing | `node sharing.js` |
| `test/core.test.js` | Tests with the memory adapter | `npm test` |

With the server running, try it with curl:

```bash
curl -X POST localhost:3000/tenants -H "content-type: application/json" -d '{"name":"Acme Corp","slug":"acme"}'
curl -X POST acme.localhost:3000/notes -H "content-type: application/json" -d '{"text":"Acme launch plan"}'
curl acme.localhost:3000/notes
curl localhost:3000/notes          # {"error":"Tenant not found"}
```

**In your own app,** replace `createMemoryAdapter()` in `tenant.js` with your database's adapter, for example `createMongoAdapter({ connection })` or `createPostgresAdapter({ connection })`. The rest of the code stays the same.

The admin routes in `app.js` (`POST /tenants`, `PATCH /tenants/:slug`) have no login in this demo. Protect them in a real app.
