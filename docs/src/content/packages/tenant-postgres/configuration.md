# Configuration


## createPostgresAdapter options

**Simple explanation:** One option is required: where your database is.

| Name | Type | Default | Description |
|---|---|---|---|
| `connection` | `string` | — | Connection string. Required. |
| `dbPrefix` | `string` | `'tenant_'` | Prefix for per-tenant schemas / databases: `tenant_acme`. |
| `tablePrefix` | `string` | — | 0.2.5+. In front of every table the adapter makes: `'nt_'` gives `nt_tenants`, `nt_users`. Use it when your database already has tables with these names. Set it before the first start: changing it later hides the data. |
| `migrationsFolder` | `string` | — | Folder with `.sql` migration files. |
| `pool` | object | `pg` defaults | 0.2.4+. `max`, `connectionTimeoutMillis`, `idleTimeoutMillis`, `ssl`, `statement_timeout`, for every pool. `max` is per pool: each `schema` / `database` tenant has its own. |
| `extensionsSchema` | `string` | — | 0.2.4+. A schema for extensions such as `citext`, added to each tenant's `search_path`. Not `public`. |
| `adoptExisting` | `boolean` | `false` | 0.2.4+. Use a schema / database that already exists and was not made by this adapter. |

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
