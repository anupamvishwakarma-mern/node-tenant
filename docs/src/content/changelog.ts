/**
 * The public changelog, newest first. Written for users: 2 to 4 short points per group.
 * Add a release only AFTER it is on npm. For a security fix, say what was wrong and which versions
 * are affected, never how to attack it. The text supports `code`, **bold** and [links](/docs/...).
 */
export type Release = {
  /** Used in the address: /docs/changelog#<id> */
  id: string;
  date: string;
  title: string;
  /** The packages in this release, and their new version. */
  versions: Array<[pkg: string, version: string]>;
  added?: string[];
  fixed?: string[];
  /** What the reader must do or check before updating. */
  update: string[];
};

export const releases: Release[] = [
  {
    id: "2026-12-31-sql-tables",
    date: "31 December 2026",
    title: "Migrations and your own tables",
    versions: [
      ["tenant-core", "0.3.4"],
      ["tenant-postgres", "0.2.5"],
      ["tenant-mysql", "0.2.5"],
      ["tenant-sqlserver", "0.2.5"],
      ["tenant-express", "0.1.7"],
      ["tenant-mongoose", "0.3.3"],
      ["tenant-mongodb", "0.2.5"],
      ["tenant-storage-mongodb", "0.2.5"],
      ["tenant-storage-prisma", "0.2.5"],
      ["tenant-prisma", "0.3.3"],
      ["tenant-ai", "0.1.0-beta.4"],
    ],
    added: [
      "PostgreSQL, MySQL and SQL Server adapters have a `tablePrefix` option, so their tables don't collide with yours.",
      "`createTenant({ baseDomain })`, `releaseSlug()`, and a `maxConnections` option for `createConnectionPool`.",
    ],
    fixed: [
      "tenant-postgres: a migration and its record are saved together, so a failed run can simply be repeated.",
      "A table of your own with the same name as one of ours now gives a clear error.",
      "Up to tenant-core 0.3.3: the slug of a deleted schema / database tenant could be given to a new tenant while the old data was still there.",
      "`pathResolver` under a mounted router, typos in AI `rowFilters`, and more sensitive field names.",
    ],
    update: ["`npm install @node-tenant/tenant-core@latest` and your adapter. Deleting a tenant with its own database now needs `deleteData: true`.", "Set `tablePrefix` only on a new install: changing it later hides existing data."],
  },
  {
    id: "2026-12-30-isolation",
    date: "30 December 2026",
    title: "Security fixes for tenant isolation",
    versions: [
      ["tenant-core", "0.3.3"],
      ["tenant-mongoose", "0.3.2"],
      ["tenant-mongodb", "0.2.4"],
      ["tenant-storage-mongodb", "0.2.4"],
      ["tenant-storage-prisma", "0.2.4"],
      ["tenant-postgres", "0.2.4"],
      ["tenant-mysql", "0.2.4"],
      ["tenant-prisma", "0.3.2"],
      ["tenant-sqlserver", "0.2.4"],
      ["tenant-express", "0.1.6"],
      ["tenant-ai", "0.1.0-beta.3"],
    ],
    added: [
      "tenant-prisma: new option `maxClients` and `disconnectTenantPrisma()`.",
      "tenant-sqlserver: new option `adoptExisting`, and more connection string options such as `instanceName`.",
      "`createMysqlAdapter()` has new options: `pool` and `adoptExisting`.",
      "`createPostgresAdapter()` has new options: `pool`, `extensionsSchema` and `adoptExisting`.",
      "`subdomainResolver(storage, { baseDomain })` matches only subdomains of your own domain.",
      "`createMongoDBDatabaseAdapter()` has a `controlDatabase` option.",
      "`createPrismaStorage()` accepts clients made with `$extends()` or the `prisma-client` generator.",
    ],
    fixed: [
      "**Security, tenant-prisma 0.3.1 and older:** with a schema per tenant, a shared schema name was accepted as a slug, and a reused slug got the earlier tenant's client.",
      "tenant-prisma: `deleteData: true` no longer reports success when it can't delete the rows.",
      "**Security, tenant-sqlserver 0.2.3 and older:** with a database or schema per tenant, an existing one could be taken over and later dropped.",
      "tenant-sqlserver: a schema tenant with its own procedures or functions could not be deleted, and `encrypt=False` was ignored.",
      "**Security, tenant-mysql 0.2.3 and older:** with `mysql2` 3.16.3 or older, an object passed as an id was read as SQL, and an existing database could be taken over.",
      "MySQL tenant pools closed no idle connections and could use up the server.",
      "**Security, tenant-postgres 0.2.3 and older:** some connection setups did not keep schema tenants apart, an existing schema or database could be taken over, and the old `createPostgresDatabaseAdapter()` accepted shared schema names.",
      "**Security, tenant-storage-mongodb 0.2.3 and older:** ids were not checked, so request JSON passed as an id could select or delete another tenant's records. After a failed index build, two tenants could get the same slug.",
      "Sharing a resource twice made two records, and removing one left the access. It now keeps one.",
      "**Security, tenant-core 0.3.2 and older:** `canAccessResource()` answered `true` when the tenant id was empty.",
      "**Security, tenant-mongoose 0.3.1 and older with Mongoose older than 8.2.0:** some writes were not limited to the current tenant.",
      "**Security, tenant-mongodb and tenant-storage-mongodb 0.2.3 and older:** with a database per tenant, the database that holds the tenant list was not protected, and a changed slug left the tenant's data behind. In `tenant.db()`, filter values were not checked.",
      "**tenant-core 0.3.2 and older:** `tenantCacheKey()` gave the same key for different objects.",
      "Rows written while a tenant was being deleted could stay, a failing plugin hook reported a saved change as failed, and two `attachTenant()` calls at once could both succeed.",
      "Loading tenant-core with both `import` and `require` made two separate tenant contexts.",
      "An `async` `onNotFound` that failed, or an unreachable MongoDB in `createConnectionPool()`, ended the Node process.",
      "`updateTenant()` can no longer change a tenant's id. `$text` works in Mongoose aggregations.",
      "Deleting a MySQL database tenant no longer waits endlessly for an open transaction: it gives an error after 30 seconds.",
    ],
    update: [
      "Update now: `npm install @node-tenant/tenant-core@latest`, and the other packages above that you use.",
      "tenant-mongoose needs Mongoose 8.2.0 or later. It refuses to start on older versions.",
      "`createMongoDBDatabaseAdapter()` with its own tenant list: check that no tenant has the slug of that database (for example `control` with `tenant_control`).",
      "The slug of a tenant with its own database or schema can no longer be changed. If you changed one before, check for a database or schema under the old name.",
      "`tenant.db()` filters take plain values only, one sort field, and no `skip`.",
      "`createPrismaStorage()`: `updateTenant()` no longer changes `strategy`.",
      "tenant-storage-mongodb: if your data has duplicate slugs or domains, new ones are refused until you fix it. If you pass request data as an id, check that it is text.",
      "tenant-prisma: with a schema or database per tenant, drop it when you delete the tenant. Reusing the slug is refused unless you set `allowSlugReuse`.",
      "tenant-sqlserver: a schema or database that exists but was not made for the tenant is now refused. Do not let two apps share the ones made by 0.2.3.",
      "tenant-mysql needs `mysql2` 3.17.0 or later. A database that exists but was not made for the tenant is now refused.",
      "tenant-postgres needs `pg` 8.3.0 or later. A schema or database that exists but was not made for the tenant is now refused.",
      "`updateTenant()` no longer accepts another `strategy` or an unknown `status`. `sort` takes `1` or `-1`, and `tenantCacheKey()` takes text and numbers only.",
      "`tenant.db().delete()` needs a filter; use `delete({})` to delete everything. SQL databases now refuse a second sort field and `skip`.",
    ],
  },
  {
    id: "2026-12-30",
    date: "30 December 2026",
    title: "Security fixes for @node-tenant/ai",
    versions: [["tenant-ai", "0.1.0-beta.2"]],
    added: [
      "New options: `rowFilters` (soft delete), `onlyFields`, `unhide`, `piiSearchable` and `writes.allowSelfApproval`.",
    ],
    fixed: [
      "**Security, 0.1.0-beta.0 and beta.1:** with Prisma 7, an approved write was not checked for links to another tenant. Prisma 7 is now refused; use Prisma 5 or 6.",
      "**Security, beta.0 and beta.1:** personal-data masking and the list of hidden field names had gaps, one user could use up the tenant's rate limit, and approved Mongoose updates skipped schema validators.",
      "`contains` treats `%` and `_` as ordinary characters on SQL databases (SQLite refuses them).",
    ],
    update: [
      "Update now: `npm install @node-tenant/ai@beta`.",
      "Fields such as `salary`, `pin` or `dob` are now hidden. Use `unhide` to show one again.",
      "With `detectPII` on, `contains`, `gt` and `lt` are refused on text fields unless listed in `piiSearchable`.",
      "`ask()` now gives a permission refusal back to the AI instead of throwing.",
    ],
  },
  {
    id: "2026-12-24",
    date: "24 December 2026",
    title: "New docs address: node-tenant.com",
    versions: [
      ["tenant-ai", "0.1.0-beta.1"],
      ["tenant-core", "0.3.2"],
      ["tenant-prisma", "0.3.1"],
      ["tenant-mongoose", "0.3.1"],
      ["tenant-express", "0.1.5"],
      ["tenant-mongodb", "0.2.3"],
      ["tenant-postgres", "0.2.3"],
      ["tenant-mysql", "0.2.3"],
      ["tenant-sqlserver", "0.2.3"],
      ["tenant-storage-mongodb", "0.2.3"],
      ["tenant-storage-prisma", "0.2.3"],
    ],
    added: [
      "The npm page of every package now links to its docs, the GitHub repository and the issue tracker.",
      "Setup errors from `tenant-core` now show a full docs link you can open.",
    ],
    fixed: ["The docs links of `@node-tenant/ai` opened an old address that no longer works. They now open https://node-tenant.com."],
    update: [
      "Nothing to change in your code: this release has no API changes.",
      "`@node-tenant/ai` 0.1.0-beta.1 needs `@node-tenant/tenant-core` 0.3.2 or later. Update both together.",
      "Did you save a link to the old docs address? Change it to https://node-tenant.com.",
    ],
  },
  {
    id: "2026-12-23",
    date: "23 December 2026",
    title: "@node-tenant/ai beta",
    versions: [["tenant-ai", "0.1.0-beta.0"]],
    added: [
      "First public beta of `@node-tenant/ai`: your users can ask an AI about their own data, and the AI never gets your database. Install it with `npm install @node-tenant/ai@beta`.",
      "Works with Mongoose and Prisma, and with OpenAI, Anthropic, Gemini, a local model or an MCP client. Start with the [AI Quick Start](/docs/tenant-ai/quick-start).",
      "Every request gets the tenant from your app, never from the AI. Sensitive fields are hidden, and every call is written to the audit log.",
    ],
    update: [
      "This is a beta: the API can still change before 1.0. Pin the exact version (`0.1.0-beta.0`) if you build on it.",
      "It needs `@node-tenant/tenant-core` 0.3.1 or later.",
      "Tried it? [Share your feedback](https://github.com/anupamvishwakarma-mern/node-tenant/discussions/new?category=beta-feedback).",
    ],
  },
  {
    id: "2026-12-22",
    date: "22 December 2026",
    title: "Stronger tenant isolation",
    versions: [
      ["tenant-core", "0.3.1"],
      ["tenant-prisma", "0.3.0"],
      ["tenant-mongoose", "0.3.0"],
      ["tenant-mongodb", "0.2.2"],
      ["tenant-postgres", "0.2.2"],
      ["tenant-mysql", "0.2.2"],
      ["tenant-sqlserver", "0.2.2"],
      ["tenant-storage-mongodb", "0.2.2"],
      ["tenant-storage-prisma", "0.2.2"],
    ],
    added: [
      "Several servers can start and migrate together. Each migration file runs once.",
      "Deleting a tenant also removes its domains, shares and relationships.",
      "Upload middleware such as `multer` works after `tenant.middleware()`.",
      "Your app keeps running when PostgreSQL restarts, and connects by itself when MongoDB starts late.",
    ],
    fixed: [
      "**Security update, tenant-prisma 0.2.1 and older:** relations now stay inside one tenant.",
      "**Security update, tenant-mongoose 0.2.1 and older:** a document now always stays in its tenant when you save or update it.",
      "**Security update, tenant-postgres and tenant-sqlserver 0.2.1 and older:** the older `createPostgresDatabaseAdapter()` and `createSQLServerDatabaseAdapter()` now keep tenant work out of the main database.",
    ],
    update: [
      "A filter that names another tenant now throws. Remove `tenantId` from your filters: the current tenant is added for you.",
      "tenant-prisma: [check your existing links once](/docs/tenant-prisma/production#advanced-notes-2).",
      "Do you use one of the two older functions with `database` tenants, without `getTenantPool`? Look for tenant tables in your main database. See the notes for [PostgreSQL](/docs/tenant-postgres/troubleshooting#upgrading) and [SQL Server](/docs/tenant-sqlserver/troubleshooting#upgrading).",
      "tenant-mongodb: an `undefined` filter value now matches nothing. Use `null` to find documents without a field.",
    ],
  },
  {
    id: "2026-12-21",
    date: "21 December 2026",
    title: "Organizations",
    versions: [
      ["tenant-core", "0.3.0"],
      ["tenant-express", "0.1.4"],
      ["tenant-mongodb", "0.2.1"],
      ["tenant-mongoose", "0.2.1"],
      ["tenant-storage-mongodb", "0.2.1"],
      ["tenant-postgres", "0.2.1"],
      ["tenant-mysql", "0.2.1"],
      ["tenant-sqlserver", "0.2.1"],
      ["tenant-prisma", "0.2.1"],
      ["tenant-storage-prisma", "0.2.1"],
    ],
    added: [
      "**Organizations:** group many tenants under one company. See [Organizations](/docs/organizations).",
      "**Organization admins:** one person can switch between the tenants of their company. Every switch is checked and logged.",
      "`tenantCacheKey()` puts the tenant into your cache keys, so cached data never mixes.",
    ],
    fixed: [
      "tenant-postgres: deleting a tenant with its own database now waits until all connections are closed.",
      "tenant-storage-mongodb: `updateTenant()` with `null` now removes the field.",
    ],
    update: [
      "`deleteOrganization(id)` now refuses while the organization has tenants. Pass `{ detachTenants: true }` to take them out first.",
      "Organization slugs must be unique and follow the tenant slug rules. Rename `acme-group` to `acme_group`.",
      "Unknown organization ids now throw `OrganizationNotFoundError`.",
    ],
  },
  {
    id: "2026-12-09",
    date: "9 December 2026",
    title: "Prisma packages",
    versions: [
      ["tenant-prisma", "0.2.0"],
      ["tenant-storage-prisma", "0.2.0"],
    ],
    added: [
      "**First release of tenant-prisma.** Every Prisma query is limited to the current tenant. Works with Prisma 5, 6 and 7.",
      "tenant-storage-prisma is no longer a preview.",
    ],
    fixed: [
      "tenant-storage-prisma: `deleteTenant()` was blocked by the audit log. It works now, and the audit log stays.",
      "tenant-storage-prisma: a slug or domain that is taken gives a clear error message.",
    ],
    update: [
      "Did you use tenant-storage-prisma before? Copy its `schema.prisma` models again. Then run `prisma db push` or a migration.",
    ],
  },
  {
    id: "2026-12-01",
    date: "1 December 2026",
    title: "SQL databases",
    versions: [
      ["tenant-postgres", "0.2.0"],
      ["tenant-mysql", "0.2.0"],
      ["tenant-sqlserver", "0.2.0"],
    ],
    added: [
      "`createPostgresAdapter()`, with all three strategies and SQL migrations.",
      "**First release of tenant-mysql and tenant-sqlserver**, with `createMysqlAdapter()` and `createSqlServerAdapter()`.",
      "The same `tenant.db()` code works on every database. See [Switching Databases](/docs/switching-databases).",
    ],
    fixed: [
      "**Security:** the older `createPostgresDatabaseAdapter()` now checks the tenant slug before every SQL statement. Update if you use tenant-postgres 0.1.0.",
    ],
    update: ["Nothing must change in your code. The older functions still exist, but new apps should use the new ones."],
  },
  {
    id: "2026-11-29",
    date: "29 November 2026",
    title: "One setup for every app",
    versions: [
      ["tenant-core", "0.2.0"],
      ["tenant-express", "0.1.3"],
      ["tenant-mongodb", "0.2.0"],
      ["tenant-mongoose", "0.2.0"],
      ["tenant-storage-mongodb", "0.2.0"],
    ],
    added: [
      "`createTenant()` sets up everything in one call, with `tenant.middleware()` for Express.",
      "tenant-mongoose: `tenantIdPlugin` filters all queries in a shared database.",
      "tenant-mongodb: `createMongoAdapter()`. tenant-storage-mongodb: `mongooseStorage()`.",
      "`deleteTenant(id, { deleteData: true })` also deletes the data of the tenant.",
    ],
    fixed: [
      "**Security:** a share that has expired no longer gives access. Update if you share data between tenants.",
      "tenant-storage-mongodb: two requests at the same time could create the same slug twice. A unique index now stops this.",
      "tenant-mongoose: `createConnectionPool` now works in projects that use `import`.",
    ],
    update: [
      "Tenant slugs are now checked. Only `a-z`, `0-9` and `_` are allowed, up to 50 characters. Slugs with dashes or capital letters are refused on create and update.",
      "Does your tenant list hold the same slug twice? Fix that first, or the unique index can't be created.",
    ],
  },
  {
    id: "first-versions",
    date: "July and August 2026",
    title: "First versions (0.1)",
    versions: [
      ["tenant-core", "0.1.0 to 0.1.2"],
      ["tenant-express", "0.1.0 to 0.1.2"],
      ["tenant-mongodb", "0.1.0 to 0.1.3"],
      ["tenant-mongoose", "0.1.0 to 0.1.3"],
      ["tenant-storage-mongodb", "0.1.0 to 0.1.3"],
      ["tenant-postgres", "0.1.0"],
      ["tenant-storage-prisma", "0.1.0 to 0.1.2"],
    ],
    update: ["There are no detailed notes for these versions. Use a newer version."],
  },
];
