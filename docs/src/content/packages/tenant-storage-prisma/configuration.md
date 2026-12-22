# Configuration


## createPrismaStorage parameters

**Simple explanation:** There is one parameter: your Prisma client.

| Name | Type | Default | Description |
|---|---|---|---|
| `prisma` | `PrismaClient` | — | Required. The plain client, not a tenant client. |

```js
import { createPrismaStorage } from '@node-tenant/tenant-storage-prisma';
import { prisma } from './db.js';

const storage = createPrismaStorage(prisma);
```

### Common Mistakes

- Looking for table name options. Change `@@map("tenants")` in your schema if you need other names.

### Advanced notes

The package uses the **model** names, such as `prisma.tenant`. Keep those.

## Environment variables

**Simple explanation:** The package reads none. Prisma reads your database URL.

| Name | Type | Default | Description |
|---|---|---|---|
| `DATABASE_URL` | `string` | — | The usual name in `schema.prisma` |

```bash
# .env
DATABASE_URL="postgresql://USER:PASSWORD@localhost:5432/my_tenant_app"
```

### Common Mistakes

- Putting `.env` into git.

### Advanced notes

Prisma 7 does not read `.env` by itself. See [Prisma 5, 6 and 7](../tenant-prisma/guides.md#prisma-5-6-and-7).
