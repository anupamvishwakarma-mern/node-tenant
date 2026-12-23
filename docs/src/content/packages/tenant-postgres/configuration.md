# Configuration


## createPostgresAdapter options

**Simple explanation:** One option is required: where your database is.

| Name | Type | Default | Description |
|---|---|---|---|
| `connection` | `string` | — | Connection string. Required. |
| `dbPrefix` | `string` | `'tenant_'` | Prefix for per-tenant schemas / databases: `tenant_acme`. |
| `migrationsFolder` | `string` | — | Folder with `.sql` migration files. |

```js
import { createPostgresAdapter } from '@node-tenant/tenant-postgres';

const adapter = createPostgresAdapter({
  connection: 'postgres://user:pass@localhost:5432/myapp',
  dbPrefix: 'myapp_',
  migrationsFolder: './migrations',
});
await adapter.close();
```

**What happened here?** Acme would get `myapp_acme`.

### Common Mistakes

- A prefix with capital letters or dashes. Allowed: `a-z`, `0-9`, `_`.
- A relative `migrationsFolder` when you start Node from another folder. It counts from where you run `node`.

### Advanced notes

Prefix plus slug can have 63 characters at most. With 50 characters for the slug, keep the prefix at 13 or fewer.

## Connection string

**Simple explanation:** One line of text with user, password, server and database.

```text
postgres://USER:PASSWORD@HOST:PORT/DATABASE
```

| Part | Example | Default |
|---|---|---|
| `USER:PASSWORD` | `app:s3cret` | — |
| `HOST` | `localhost` | — |
| `PORT` | `5432` | `5432` |
| `DATABASE` | `myapp` | — |
| `?sslmode=` | `verify-full` | No TLS |

### Common Mistakes

- `@`, `/` or `#` in the password without encoding. `encodeURIComponent()` helps.

### Advanced notes

These settings are read by `pg`. They apply to every pool of the adapter.

## Environment variables

**Simple explanation:** The package reads none. You pass the value in.

| Name | Type | Default | Description |
|---|---|---|---|
| `DATABASE_URL` | `string` | — | Example name from these docs, for `connection` |

```bash
DATABASE_URL="postgres://user:pass@localhost:5432/myapp" node server.js
```

### Common Mistakes

- Putting `.env` into git. Add it to `.gitignore`.

### Advanced notes

Node 20.6 and newer can load the file: `node --env-file=.env server.js`.
