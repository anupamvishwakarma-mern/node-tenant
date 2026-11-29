# Example — Express + MongoDB (Mongoose) + `tenantId` strategy

This is the exact code from the [5-Minute Quick Start](../../README.md#5-minute-quick-start).

```bash
# MongoDB must be running on mongodb://127.0.0.1:27017 (or set MONGO_URI)
pnpm install
pnpm --filter example-express-mongodb-mongoose start
```

```bash
curl -X POST -H "x-tenant-id: acme" -H "content-type: application/json" -d '{"text":"hello from acme"}' http://localhost:3000/notes
curl -H "x-tenant-id: acme"   http://localhost:3000/notes   # → acme's note
curl -H "x-tenant-id: globex" http://localhost:3000/notes   # → []  (isolated!)
```
