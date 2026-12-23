# node-tenant + Mongoose: code from the video

Every file here is the code typed in the video, file by file.

**You need:** Node.js 20.6+ and a running MongoDB. Copy `.env.example` to `.env` and put in your own connection string.

## Files

| File | What it is |
|---|---|
| `.env.example` | Connection string: copy to `.env` and fill in your own |
| `db.js` | one MongoDB connection, shared by every tenant |
| `models.js` | your Mongoose models |
| `tenant.js` | your whole multi-tenant setup |
| `server.js` | Express app |
| `check.js` | try to break the isolation |
| `per-tenant.js` | strategy 'database': every tenant gets its own database |

## Steps (same order as the video)

```bash
npm init -y
npm pkg set type=module
npm install express mongoose @node-tenant/tenant-core @node-tenant/tenant-mongoose @node-tenant/tenant-storage-mongodb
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
curl -X POST globex.localhost:3000/users -H "content-type: application/json" -d '{"name":"Priya","email":"priya@globex.com"}'

curl acme.localhost:3000/users
curl globex.localhost:3000/users
curl localhost:3000/users              # no tenant → {"error":"Tenant not found"}
```

The extra scripts from the video:

```bash
node --env-file=.env check.js
```

`acme.localhost` and `globex.localhost` work without any setup: browsers and curl send `*.localhost` to your own computer.

Docs: https://node-tenant-docs.vercel.app · Code: https://github.com/anupamvishwakarma-mern/node-tenant
