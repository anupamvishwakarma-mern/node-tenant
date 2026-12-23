# node-tenant + MongoDB: code from the video

Every file here is the code typed in the video, file by file.

**You need:** Node.js 20.6+ and a running MongoDB. Copy `.env.example` to `.env` and put in your own connection string.

## Files

| File | What it is |
|---|---|
| `.env.example` | Connection string: copy to `.env` and fill in your own |
| `tenant.js` | your whole multi-tenant setup |
| `app.js` | Express routes (no database code here) |
| `server.js` | start the HTTP server |

## Steps (same order as the video)

```bash
npm init -y
npm pkg set type=module
npm install express mongodb @node-tenant/tenant-core @node-tenant/tenant-mongodb
```

Start the server:

```bash
node --env-file=.env server.js
```

In a second terminal: create two tenants, add data, then read it back per tenant:

```bash
curl -X POST localhost:3000/tenants -H "content-type: application/json" -d '{"name":"Acme Corp","slug":"acme"}'
curl -X POST localhost:3000/tenants -H "content-type: application/json" -d '{"name":"Globex","slug":"globex"}'

curl -X POST acme.localhost:3000/users -H "content-type: application/json" -d '{"name":"Rahul","email":"rahul@acme.com"}'

curl acme.localhost:3000/users
curl globex.localhost:3000/users
```

`acme.localhost` and `globex.localhost` work without any setup: browsers and curl send `*.localhost` to your own computer.

Docs: https://node-tenant-docs.vercel.app · Code: https://github.com/anupamvishwakarma-mern/node-tenant
