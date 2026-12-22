# Configuration


## createMongoAdapter options

**Simple explanation:** One option is required: where your MongoDB is.

| Name | Type | Default | Description |
|---|---|---|---|
| `connection` | `string` | — | Required. Connection string with a database name. |
| `dbPrefix` | `string` | `'tenant_'` | Start of the name of each tenant database. |
| `migrationsFolder` | `string` | — | Has no effect here. MongoDB uses an external tool. |

```js
import { createTenant } from '@node-tenant/tenant-core';
import { createMongoAdapter } from '@node-tenant/tenant-mongodb';

const adapter = createMongoAdapter({
  connection: 'mongodb://localhost:27017/myapp?maxPoolSize=20',
  dbPrefix: 'myapp_',
});
const tenant = createTenant({ strategy: 'database', adapter });
const acme = await tenant.ensureTenant({ name: 'Acme Corp', slug: 'acme' });
console.log((await adapter.switchTo(acme)).databaseName);
await tenant.close();
// Output: myapp_acme
```

**What happened here?** The prefix keeps the databases of two apps apart on one server.

### Common Mistakes

- A prefix with capital letters or dashes. Allowed: `a-z`, `0-9`, `_`.
- Two apps with the same prefix on one server. They would share `tenant_acme`.

### Advanced notes

MongoDB allows database names up to 63 bytes. With 50 characters for the slug, keep the prefix at 13 or fewer.

## createMongoDBDatabaseAdapter options

**Simple explanation:** For [manual wiring](guides.md#manual-wiring) only.

| Name | Type | Default | Description |
|---|---|---|---|
| `client` | `MongoClient` | — | Required. Your connected client. |
| `dbPrefix` | `string` | `'tenant_'` | Start of the database names. |

```js
import { MongoClient } from 'mongodb';
import { createMongoDBDatabaseAdapter } from '@node-tenant/tenant-mongodb';

const databases = createMongoDBDatabaseAdapter({ client: new MongoClient('mongodb://127.0.0.1:27017'), dbPrefix: 'myapp_' });
```

### Common Mistakes

- Mixing both functions with different prefixes.

### Advanced notes

This function does not check the prefix. Never build it from user input.

## Environment variables

**Simple explanation:** The package reads none. You pass the value in.

| Name | Type | Default | Description |
|---|---|---|---|
| `DATABASE_URL` | `string` | — | Example name from these docs, for `connection` |

```bash
DATABASE_URL="mongodb://localhost:27017/myapp" node server.js
```

### Common Mistakes

- Special characters in the password. Encode them, for example `@` as `%40`.

### Advanced notes

Keep the connection string out of git.
