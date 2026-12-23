# node-tenant + Prisma: code from the video

Every file here is the code typed in the video, file by file.

**You need:** Node.js 20.6+ and a running PostgreSQL (or any database Prisma supports). Copy `.env.example` to `.env` and put in your own connection string.

## Files

| File | What it is |
|---|---|
| `.env.example` | Connection string: copy to `.env` and fill in your own |
| `prisma/schema.prisma` |  |
| `db.js` | two Prisma clients |
| `tenant.js` | your whole multi-tenant setup |
| `app.js` | Express routes (no tenantId anywhere) |
| `server.js` | start the HTTP server |
| `checks.js` | try to break the isolation, on purpose |
| `cleanup.js` | delete a tenant together with its data |
| `per-tenant.js` | schema or database strategy: one client per tenant |

## Steps (same order as the video)

```bash
npm init -y
npm pkg set type=module
npm install express @prisma/client @node-tenant/tenant-core @node-tenant/tenant-prisma @node-tenant/tenant-storage-prisma
npm install -D prisma
npx prisma db push           # creates the tables from prisma/schema.prisma
```

Start the server:

```bash
node --env-file=.env server.js
```

In a second terminal: create two tenants, add data, then read it back per tenant:

```bash
curl -X POST localhost:3000/tenants -H "content-type: application/json" -d '{"name":"Acme Corp","slug":"acme"}'
curl -X POST localhost:3000/tenants -H "content-type: application/json" -d '{"name":"Globex Inc","slug":"globex"}'
curl -X POST localhost:3000/tenants -H "content-type: application/json" -d '{"name":"Bad Corp","slug":"Bad Corp"}'   # invalid slug → error

curl -X POST acme.localhost:3000/users -H "content-type: application/json" -d '{"name":"Rahul","email":"rahul@acme.com"}'
curl -X POST acme.localhost:3000/users -H "content-type: application/json" -d '{"name":"Amit","email":"amit@acme.com"}'
curl -X POST globex.localhost:3000/users -H "content-type: application/json" -d '{"name":"Priya","email":"priya@globex.com"}'

curl acme.localhost:3000/users
curl globex.localhost:3000/users
curl localhost:3000/users              # no tenant → {"error":"Tenant not found"}
```

The extra scripts from the video:

```bash
node --env-file=.env checks.js
node --env-file=.env cleanup.js
```

`acme.localhost` and `globex.localhost` work without any setup: browsers and curl send `*.localhost` to your own computer.

Docs: https://node-tenant-docs.vercel.app · Code: https://github.com/anupamvishwakarma-mern/node-tenant
