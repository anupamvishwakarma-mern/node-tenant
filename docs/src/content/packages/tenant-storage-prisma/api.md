# API reference


## createPrismaStorage

**Simple explanation:** Returns a storage for `createTenant({ storage })`.

`createPrismaStorage(prisma)` → `StorageAdapter`

| Parameter | Type |
|---|---|
| `prisma` | Your `PrismaClient`. Since 0.2.4, also a client made with `$extends()` or the `prisma-client` generator |

Since 0.2.4, `updateTenant()` changes only `name`, `slug`, `status`, `config`, `metadata` and `organizationId`.

Errors you may see:

| Message | Why |
|---|---|
| `Tenant slug "x" already exists` | Another tenant has this slug. Starts with `[tenant-core]` when `addTenant` finds it first. |
| `Domain "x" already exists` | Another tenant has this domain. |

A slug can be used only once:

```js
import { tenant } from './tenant.js';

await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' });

// The same slug again — you get an error
try {
  await tenant.addTenant({ name: 'Acme again', slug: 'acme' });
} catch (err) {
  console.log(err.message);
}
// Output: [tenant-core] Tenant slug "acme" already exists
```

**What happened here?** The second "acme" was refused. This also holds when two requests arrive at the same time.

### Common Mistakes

- Calling `storage.createTenant()` directly. It skips the slug check, events and audit log. Use `tenant.addTenant()`.

### Advanced notes

All methods are described in [tenant-core: Interfaces](../tenant-core/api.md#interfaces).
