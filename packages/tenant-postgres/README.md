# @node-tenant/tenant-postgres

A powerful PostgreSQL database adapter for the `@node-tenant` ecosystem. This package natively supports **both** Schema-per-tenant and Database-per-tenant isolation strategies, providing full connection pooling, context switching, and raw SQL migration execution capabilities.

## Features

- **Schema Strategy Support:** Creates PostgreSQL schemas per tenant and dynamically switches contexts using `SET search_path TO "slug"`. Extremely efficient for sharing a single connection pool.
- **Database Strategy Support:** Creates physical standalone PostgreSQL databases for complete data isolation. Switches context using a dedicated connection pool per tenant.
- **Native SQL Migrations:** Built-in lightweight migration runner that executes raw `.sql` files within the tenant's isolated context.
- **Connection Switching Lifecycle:** Clean abstractions over `pg.Pool` that seamlessly hook into your HTTP middleware and `@node-tenant/tenant-core`.

## Prerequisites

- Node.js >= 16.x
- PostgreSQL >= 11 (requires `CREATEDB` role for 'database' strategy, or `CREATE` for 'schema' strategy).
- `pg` >= 8.0.0 (Peer Dependency)

## Installation

```bash
npm install @node-tenant/tenant-postgres pg
npm install @node-tenant/tenant-core
```

## Quick Start

```typescript
import { Pool } from 'pg';
import { createPostgresDatabaseAdapter } from '@node-tenant/tenant-postgres';

// 1. Initialize pools
const adminPool = new Pool({ connectionString: 'postgres://user:pass@localhost:5432/my_admin_db' });
const adapter = createPostgresDatabaseAdapter({
  adminPool,
  // Required if using 'database' strategy
  getTenantPool: (slug) => new Pool({ connectionString: `postgres://user:pass@localhost:5432/tenant_${slug}` }),
});

// 2. Provision and Migrate a Tenant
const tenant = { id: 1, slug: 'test_tenant', strategy: 'schema' }; // or 'database'

async function run() {
  // Creates the schema or database
  await adapter.createTenantDatabase(tenant);
  
  // Reads and runs .sql files in the folder against the tenant schema/db
  await adapter.migrateTenant(tenant, './migrations');
  
  // 3. Query the Tenant
  const client = await adapter.switchTenant(tenant);
  try {
    await client.query("INSERT INTO users (name) VALUES ('Alice')");
    const res = await client.query("SELECT * FROM users");
    console.log("Tenant Users:", res.rows);
  } finally {
    // ALWAYS release the client
    client.release();
  }
}
run();
```

## Documentation

For full setup guides, lifecycle documentation, best practices, and production deployment checklists, please see the [Official Node Tenant Documentation](https://your-docs-site.com/docs/tenant-postgres).

## License
MIT
