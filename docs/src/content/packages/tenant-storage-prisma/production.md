# Production: security, testing, performance


## Security and data isolation

**Simple explanation:** The tenant list names all your customers. Protect it like your user table.

```js
import { prisma } from './db.js';
import { tenant } from './tenant.js';

await tenant.addTenant({ name: 'Acme Corp', slug: 'acme', config: { apiKey: 'secret' } });
const { name, slug } = await tenant.getTenant('acme');
console.log({ name, slug }); // send only what the browser needs
await prisma.$disconnect();
// Output: { name: 'Acme Corp', slug: 'acme' }
```

**What happened here?** We picked two fields. The full record has `config` and `metadata` too.

Checklist:

- [ ] Use the plain `prisma` client for the tenant list only. It sees everything.
- [ ] Do not store real secrets in `config`. It is saved as plain text. (Our example does it to show the danger.)
- [ ] Protect routes that create or delete tenants.
- [ ] Make backups before you delete tenants.

### Common Mistakes

- Returning a full tenant record from an API route.

### Advanced notes

`audit_logs` grows forever. Plan how long you keep it.

## Testing guide

**Simple explanation:** Use a separate test database. Create the tables with `prisma db push`.

<!-- run-only -->
```js
// storage.test.js
import { afterAll, expect, it } from 'vitest';
import { prisma } from './db.js';
import { tenant } from './tenant.js';

const slug = `t${Date.now()}`;

afterAll(async () => {
  await tenant.deleteTenant(slug);
  await prisma.$disconnect();
});

it('refuses a slug that is used', async () => {
  await tenant.addTenant({ name: 'First', slug });
  await expect(tenant.addTenant({ name: 'Second', slug })).rejects.toThrow('already exists');
});
```

```bash
DATABASE_URL="postgresql://user:pass@localhost:5432/myapp_test" npx prisma db push
DATABASE_URL="postgresql://user:pass@localhost:5432/myapp_test" npx vitest run
```

**What happened here?** The test used its own database and a new slug.

### Common Mistakes

- Running the tests with the `DATABASE_URL` of your real database.

### Advanced notes

For tests without a database, use [`createMemoryAdapter()`](../tenant-core/production.md#testing-guide).

## Performance and limits

**Simple explanation:** The list is read on every request. The lookups use unique columns, so they are quick.

| Limit | Value |
|---|---|
| Paging in `listTenants()` | Not available |
| `listAuditLogs(tenantId, limit)` | Newest 100 by default |
| Connections | The pool of your Prisma client |

Delete old audit logs from time to time:

```js
import { prisma } from './db.js';

const oneYearAgo = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000);
const { count } = await prisma.auditLog.deleteMany({ where: { createdAt: { lt: oneYearAgo } } });
console.log('deleted', count);
// Output: deleted 0
```

**What happened here?** No log was older than one year.

TODO: [benchmark numbers — the repository has none]

### Common Mistakes

- Loading all tenants in every request. Load the one you need.

### Advanced notes

A short cache in front of the storage saves reads. See [tenant-core: Performance](../tenant-core/production.md#performance-and-limits).
