# Configuration


## createMysqlAdapter options

**Simple explanation:** One option is required: where your database is.

| Name | Type | Default | Description |
|---|---|---|---|
| `connection` | `string` | — | Connection string. Required. |
| `dbPrefix` | `string` | `'tenant_'` | Prefix for per-tenant databases: `tenant_acme`. |
| `tablePrefix` | `string` | — | 0.2.5+. In front of every table the adapter makes: `'nt_'` gives `nt_tenants`, `nt_users`. Use it when your database already has tables with these names. Set it before the first start: changing it later hides the data. |
| `migrationsFolder` | `string` | — | Folder with `.sql` migration files. |
| `pool` | object | See below | 0.2.4+. `connectionLimit`, `maxIdle`, `idleTimeout`, `connectTimeout`, `ssl`, for every pool. Tenant pools keep at most 1 idle connection for 10 s. |
| `adoptExisting` | `boolean` | `false` | 0.2.4+. Use a tenant database that already exists and was not made by this adapter. |

```js
import { createMysqlAdapter } from '@node-tenant/tenant-mysql';

const adapter = createMysqlAdapter({
  connection: 'mysql://user:pass@localhost:3306/myapp',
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
mysql://USER:PASSWORD@HOST:PORT/DATABASE
```

| Part | Example | Default |
|---|---|---|
| `USER:PASSWORD` | `app:s3cret` | — |
| `HOST` | `localhost` | — |
| `PORT` | `3306` | `3306` |
| `DATABASE` | `myapp` | — |
| `?connectionLimit=` | `5` | `10` |
| `?ssl=` | `{"rejectUnauthorized":true}`, URL-encoded | No TLS |

### Common Mistakes

- `@`, `/` or `#` in the password without encoding. `encodeURIComponent()` helps.

### Advanced notes

Settings in the string are read by `mysql2`. The adapter sets the time zone to UTC.

## Environment variables

**Simple explanation:** The package reads none. You pass the value in.

| Name | Type | Default | Description |
|---|---|---|---|
| `DATABASE_URL` | `string` | — | Example name from these docs, for `connection` |

```bash
DATABASE_URL="mysql://user:pass@localhost:3306/myapp" node server.js
```

### Common Mistakes

- Putting `.env` into git. Add it to `.gitignore`.

### Advanced notes

Node 20.6 and newer can load the file: `node --env-file=.env server.js`.
