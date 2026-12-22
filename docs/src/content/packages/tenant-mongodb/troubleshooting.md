# Troubleshooting, FAQ and upgrading


## Common errors

**Simple explanation:** Find your message, then try the fix.

| Message | Why | Fix |
|---|---|---|
| `createMongoAdapter() needs { connection }` | No connection string | Set `DATABASE_URL` and pass it. |
| `connect ECONNREFUSED 127.0.0.1:27017` | MongoDB is not running | Start it, or check the port. |
| `MongoDB does not support the 'schema' strategy` | MongoDB has no schemas | Use `'tenantId'` or `'database'`. |
| `"tenants" is reserved for the tenant list` | You used a reserved name | Pick another collection name. |
| `Unsafe dbPrefix` | Capital letters or dashes | Use `a-z`, `0-9`, `_`. |
| `use an external migration tool` (warning) | You called `tenant.migrate()` | See [Migrations](guides.md#migrations). |
| `Transaction numbers are only allowed on a replica set member or mongos` | No replica set | Start MongoDB as a replica set. |

Test your connection string:

```bash
mongosh "mongodb://localhost:27017/myapp" --eval "db.runCommand({ ping: 1 })"
```

### Common Mistakes

- `localhost` does not work, `127.0.0.1` does. Your system prefers IPv6, but MongoDB listens on IPv4.

### Advanced notes

Fix the connection, then send the request again. From 0.2.2, you do not need to restart the process.

## FAQ

**Simple explanation:** Short answers to common questions.

**Do I need `tenant-storage-mongodb`?** Not with `createMongoAdapter()`.

**Can I use my existing collections with `tenant.db()`?** Only documents with the right `tenantId` and a string `id`. For old data, add both first:

```js
import { MongoClient } from 'mongodb';

const client = await new MongoClient('mongodb://localhost:27017').connect();
const users = client.db('myapp').collection('users');
await users.insertOne({ name: 'Rahul' }); // an old document

const acmeId = 'the-id-of-acme';
await users.updateMany({ tenantId: { $exists: false } }, [{ $set: { tenantId: acmeId, id: { $toString: '$_id' } } }]);
console.log((await users.findOne({ name: 'Rahul' })).tenantId);
await client.close();
// Output: the-id-of-acme
```

**What happened here?** All old documents now belong to Acme. Do this only when they really are Acme's.

**Can I move from `tenantId` to `database`?** Not automatically. Copy the data yourself.

### Common Mistakes

- Running that update when the data belongs to several tenants.

### Advanced notes

Make a backup before any change to all documents.

## Upgrading

**Simple explanation:** Update all `@node-tenant` packages at the same time. They must use the same `tenant-core`.

```bash
npm install @node-tenant/tenant-core@latest @node-tenant/tenant-mongodb@latest
npm ls @node-tenant/tenant-core
```

| Version | What changed |
|---|---|
| 0.2.2 | The adapter connects by itself when MongoDB starts after your app. An `undefined` filter value matches nothing, the same as in SQL: use `null` to find documents without a field. A `database` tenant can never use the main database. An existing `tenantId` index with another name is accepted. `limit: 0` returns nothing. |
| 0.2.0 | `createMongoAdapter()` is new. The old `createMongoDBDatabaseAdapter()` still works. |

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
- TODO: [minimum MongoDB server version]
