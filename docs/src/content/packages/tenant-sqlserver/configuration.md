# Configuration


## createSqlServerAdapter options

**Simple explanation:** One option is required: where your database is.

| Name | Type | Default | Description |
|---|---|---|---|
| `connection` | `string` | — | Connection string. Required. |
| `dbPrefix` | `string` | `'tenant_'` | Prefix for per-tenant schemas / databases: `tenant_acme`. |
| `tablePrefix` | `string` | — | 0.2.5+. In front of every table the adapter makes: `'nt_'` gives `nt_tenants`, `nt_users`. Use it when your database already has tables with these names. Set it before the first start: changing it later hides the data. |
| `adoptExisting` | `boolean` | `false` | 0.2.4+. Let a new tenant take over a schema / database that has no owner mark. |
| `migrationsFolder` | `string` | — | Folder with `.sql` migration files. |

```js
import { createSqlServerAdapter } from '@node-tenant/tenant-sqlserver';

const adapter = createSqlServerAdapter({
  connection: 'mssql://user:pass@localhost:1433/myapp?encrypt=false',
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
mssql://USER:PASSWORD@HOST:PORT/DATABASE
```

| Part | Example | Default |
|---|---|---|
| `USER:PASSWORD` | `app:s3cret` | — |
| `HOST` | `localhost` | — |
| `PORT` | `1433` | `1433` |
| `DATABASE` | `myapp` | — |
| `?encrypt=` | `false` | `true` |
| `?trustServerCertificate=` | `true` | `false` |

Since 0.2.4 also `instanceName`, `domain`, `appName`, `multiSubnetFailover`, `connectionTimeout`, `requestTimeout`, `poolMax` and `poolMin`. Names and `true` / `false` ignore case. Other names print a warning.

```js
import { parseSqlServerUrl } from '@node-tenant/tenant-sqlserver';

const { server, port, database, options } = parseSqlServerUrl('mssql://user:pass@localhost/myapp?trustServerCertificate=true');
console.log(server, port, database, options);
// Output: localhost 1433 myapp { encrypt: true, trustServerCertificate: true }
```

**What happened here?** The adapter reads your string in the same way. Encryption is on by default.

### Common Mistakes

- `@`, `/` or `#` in the password without encoding. `encodeURIComponent()` helps.
- A local server with its own certificate. Add `?trustServerCertificate=true`, for development only.
- Copying a string such as `Server=...;Database=...`. This package needs the URL form.

### Advanced notes

Only the parameters in this table are read. Others are ignored.

## Environment variables

**Simple explanation:** The package reads none. You pass the value in.

| Name | Type | Default | Description |
|---|---|---|---|
| `DATABASE_URL` | `string` | — | Example name from these docs, for `connection` |

```bash
DATABASE_URL="mssql://user:pass@localhost:1433/myapp?encrypt=false" node server.js
```

### Common Mistakes

- Putting `.env` into git. Add it to `.gitignore`.

### Advanced notes

Node 20.6 and newer can load the file: `node --env-file=.env server.js`.
