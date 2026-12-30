/**
 * Every code sample shown on the docs site lives here (plus quickstart.generated.ts).
 *
 * - `@snippet js` / `@snippet ts`  → type-checked against the real package exports
 *   (scripts/check-doc-snippets.mjs).
 * - `@snippet js run`              → ALSO executed in order (shared database) inside
 *   examples/express-mongodb-mongoose; its `// Output:` lines must match what it prints.
 * - `@snippet js run-alone`        → executed on its own, fresh database, same check.
 *   (scripts/verify-doc-outputs.mjs)
 *
 * Do not use backticks or template placeholders inside these strings.
 */

export {
  dbJs, modelsJs, tenantJs, serverJs, prismaDbJs, prismaTenantJs,
  anyAppJs, anyTenantMongo, anyTenantPostgres, anyTenantDiff, anyMigration, orgAdminJs,
} from "./quickstart.generated";

export const prismaUserModel = `model User {
  id       String @id @default(cuid())
  tenantId String
  name     String
  email    String

  @@index([tenantId])
}`;

// ─── Quick start (non-code parts) ───────────────────────────────────────────

export const quickStartTree = `my-tenant-app/
├── db.js         MongoDB connection
├── models.js     User model
├── tenant.js     multi-tenant setup (3 lines)
└── server.js     Express app`;

export const quickStartInstall = `mkdir my-tenant-app
cd my-tenant-app
npm init -y
npm pkg set type=module
npm install express mongoose @node-tenant/tenant-core @node-tenant/tenant-mongoose @node-tenant/tenant-storage-mongodb`;

export const quickStartRun = `node server.js

# Output: Server ready on http://localhost:3000`;

export const quickStartTry = `# 1. Create two tenants (companies)
curl -X POST http://localhost:3000/tenants -H "content-type: application/json" -d '{"name":"Acme Corp","slug":"acme"}'
# Output: {"name":"Acme Corp","slug":"acme"}

curl -X POST http://localhost:3000/tenants -H "content-type: application/json" -d '{"name":"Globex Inc","slug":"globex"}'
# Output: {"name":"Globex Inc","slug":"globex"}

# 2. Create a user in Acme (subdomain "acme" = tenant Acme)
curl -X POST http://acme.localhost:3000/users -H "content-type: application/json" -d '{"name":"Rahul","email":"rahul@acme.com"}'
# Output: {"name":"Rahul","email":"rahul@acme.com"}

# 3. Read users — each tenant sees only its own users
curl http://acme.localhost:3000/users
# Output: [{"name":"Rahul","email":"rahul@acme.com"}]

curl http://globex.localhost:3000/users
# Output: []

# 4. A request without a tenant
curl http://localhost:3000/users
# Output: {"error":"Tenant not found"}`;

// ─── What is this? ───────────────────────────────────────────────────────────

export const flowText = `Request             →  Find tenant           →  Filter data                →  Response
acme.myapp.com/users    slug "acme" → Acme       User.find() + { tenantId }    only Acme's users`;

// ─── Which strategy? ─────────────────────────────────────────────────────────

/** @snippet js run */
export const strategyExample = `import './db.js';
import { tenant } from './tenant.js';

const acme = await tenant.getTenant('acme'); // created in the quick start
console.log(acme.strategy);
// Output: tenantId`;

// ─── Common tasks (run in this order) ───────────────────────────────────────

/** @snippet js run */
export const taskCreate = `import './db.js';
import { tenant } from './tenant.js';

const initech = await tenant.addTenant({ name: 'Initech', slug: 'initech' });
console.log(initech.slug, initech.status);
// Output: initech active`;

/** @snippet js run */
export const taskCreateInvalid = `import './db.js';
import { tenant } from './tenant.js';

try {
  await tenant.addTenant({ name: 'Bad Corp', slug: 'bad-corp' });
} catch (err) {
  console.log(err.name);
}
// Output: InvalidTenantSlugError`;

/** @snippet js run */
export const taskList = `import './db.js';
import { tenant } from './tenant.js';

const all = await tenant.listTenants();
console.log(all.map((t) => t.slug));
// Output: [ 'acme', 'globex', 'initech' ]`;

/** @snippet js run */
export const taskRunAs = `import './db.js';
import { tenant } from './tenant.js';
import { User } from './models.js';

await tenant.runAsTenant('initech', async () => {
  await User.create({ name: 'Priya', email: 'priya@initech.com' });
  console.log(await User.countDocuments()); // only Initech's users
});
// Output: 1`;

/** @snippet js run */
export const taskShare = `import './db.js';
import { tenant } from './tenant.js';

const acme = await tenant.getTenant('acme');
const initech = await tenant.getTenant('initech');

// Acme shares its "report-2026" with Initech, read only
await tenant.manager.shareResource({
  resourceType: 'report',
  resourceId: 'report-2026',
  ownerTenantId: acme.id,
  targetTenantId: initech.id,
  permission: 'read',
});
console.log('shared');
// Output: shared`;

/** @snippet js run */
export const taskCheck = `import './db.js';
import { tenant } from './tenant.js';

const initech = await tenant.getTenant('initech');
const report = { tenantId: initech.id, resourceType: 'report', resourceId: 'report-2026' };

const canRead = await tenant.manager.canAccessResource({ ...report, required: 'read' });
const canWrite = await tenant.manager.canAccessResource({ ...report, required: 'write' });
console.log(canRead, canWrite);
// Output: true false`;

/** @snippet js run */
export const taskShareExpiry = `import './db.js';
import { tenant } from './tenant.js';

const acme = await tenant.getTenant('acme');
const initech = await tenant.getTenant('initech');
const oneHour = 60 * 60 * 1000;

// Share one report for 1 hour; the other share has already expired
const share = { ownerTenantId: acme.id, targetTenantId: initech.id, resourceType: 'report' };
await tenant.manager.shareResource({ ...share, resourceId: 'live', permission: 'read', expiresAt: new Date(Date.now() + oneHour) });
await tenant.manager.shareResource({ ...share, resourceId: 'old', permission: 'read', expiresAt: new Date(Date.now() - oneHour) });

const check = (resourceId) =>
  tenant.manager.canAccessResource({ tenantId: initech.id, resourceType: 'report', resourceId, required: 'read' });
console.log(await check('live'), await check('old'));
// Output: true false`;

/** @snippet js run */
export const taskDelete = `import './db.js';
import './models.js'; // load the models first, so their data is deleted too
import { tenant } from './tenant.js';

// Delete the tenant and all its data (users, ...) in one call
const result = await tenant.deleteTenant('initech', { deleteData: true });
console.log(result.deletedDocuments);
console.log((await tenant.listTenants()).map((t) => t.slug));
// Output:
// 1
// [ 'acme', 'globex' ]`;

// ─── tenant-core ─────────────────────────────────────────────────────────────

/** @snippet js run-alone */
export const coreOptions = `import { createTenant } from '@node-tenant/tenant-core';
import { mongooseStorage } from '@node-tenant/tenant-storage-mongodb';

export const tenant = createTenant({
  storage: mongooseStorage(),   // required — where tenant records are saved
  strategy: 'tenantId',         // default: 'tenantId'
  resolver: 'header',           // 'subdomain' | 'domain' | 'path' | 'header' | your own function
  headerName: 'x-tenant-id',    // only for the 'header' resolver (default 'x-tenant-id')
});
console.log(typeof tenant.middleware);
// Output: function`;

/** @snippet js run-alone */
export const coreSlug = `import { isValidTenantSlug } from '@node-tenant/tenant-core';

console.log(isValidTenantSlug('acme_corp'));
console.log(isValidTenantSlug('acme-corp'));
console.log(isValidTenantSlug('acme; DROP DATABASE'));
// Output:
// true
// false
// false`;

/** @snippet js */
export const coreContext = `import { TenantContextManager } from '@node-tenant/tenant-core';

// In any function, inside a request:
app.get('/whoami', (req, res) => {
  const current = TenantContextManager.currentOrThrow();
  res.json({ slug: current.slug });
});
// curl http://acme.localhost:3000/whoami
// Output: {"slug":"acme"}`;

/** @snippet ts */
export const coreManager = `import { TenantManager, type StorageAdapter } from '@node-tenant/tenant-core';

declare const storage: StorageAdapter;
const manager = new TenantManager({ storage });

manager.on('tenant.created', (t) => console.log('new tenant:', t.slug));
await manager.createTenant({ name: 'Acme Corp', slug: 'acme', strategy: 'tenantId', status: 'active', config: {} });
// Output: new tenant: acme`;

// ─── tenant-express ──────────────────────────────────────────────────────────

/** @snippet js */
export const expressManual = `import express from 'express';
import { tenantMiddleware, getCurrentTenant } from '@node-tenant/tenant-express';
import { tenant } from './tenant.js';

const app = express();
app.use(tenantMiddleware({ manager: tenant.manager, resolver: tenant.resolver, required: false }));

app.get('/me', (req, res) => res.json({ slug: getCurrentTenant().slug }));
// curl http://acme.localhost:3000/me
// Output: {"slug":"acme"}`;

// ─── tenant-mongoose ─────────────────────────────────────────────────────────

/** @snippet js run-alone */
export const mongoosePluginOptions = `import mongoose from 'mongoose';
import { tenantIdPlugin } from '@node-tenant/tenant-mongoose';

const auditSchema = new mongoose.Schema({ action: String });
auditSchema.plugin(tenantIdPlugin, {
  field: 'tenantId', // field name (default 'tenantId')
  strict: true,      // false = queries also run without a tenant (only for admin models)
  index: true,       // adds an index on tenantId (default true)
  deleteWithTenant: true, // deleteTenant(..., { deleteData: true }) also deletes this model's data
});
console.log(Object.keys(auditSchema.paths));
// Output: [ 'action', '_id', 'tenantId' ]`;

/** @snippet js run-alone */
export const mongooseStrict = `import { User } from './models.js';

try {
  await User.find(); // outside a request — no tenant
} catch (err) {
  console.log(err.message.slice(0, 50));
}
// Output: [tenant-mongoose] find() ran without a tenant cont`;

/** @snippet js */
export const mongooseDatabase = `import mongoose from 'mongoose';
import { createConnectionPool, useTenantModel } from '@node-tenant/tenant-mongoose';

// A separate database per tenant: tenant_acme, tenant_globex, ...
const getConnection = createConnectionPool('mongodb://127.0.0.1:27017');
const userSchema = new mongoose.Schema({ name: String });

app.get('/users', async (req, res) => {
  const User = useTenantModel('User', userSchema, getConnection); // this tenant's own database
  res.json(await User.find({}, { _id: 0, name: 1 }));
});
// curl http://acme.localhost:3000/users
// Output: [{"name":"Rahul"}]   (read from database tenant_acme)`;

// ─── tenant-mongodb ──────────────────────────────────────────────────────────

/** @snippet js run-alone */
export const mongodbAdapter = `import { MongoClient } from 'mongodb';
import { createTenant } from '@node-tenant/tenant-core';
import { createMongoStorage } from '@node-tenant/tenant-storage-mongodb';
import { createMongoDBDatabaseAdapter } from '@node-tenant/tenant-mongodb';

const client = await new MongoClient('mongodb://127.0.0.1:27017').connect();
const databases = createMongoDBDatabaseAdapter({ client }); // a separate database per tenant

const tenant = createTenant({
  strategy: 'database',
  resolver: 'subdomain',
  storage: createMongoStorage(client.db('tenant-control')),
  database: databases,
});

const acme = await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' });
const db = await databases.switchTenant(acme);
console.log(db.databaseName);
// Output: tenant_acme`;

// ─── tenant-storage-mongodb ──────────────────────────────────────────────────

/** @snippet js run-alone */
export const storageNative = `import { MongoClient } from 'mongodb';
import { createTenant } from '@node-tenant/tenant-core';
import { createMongoStorage } from '@node-tenant/tenant-storage-mongodb';

const client = await new MongoClient('mongodb://127.0.0.1:27017').connect();
const tenant = createTenant({ resolver: 'subdomain', storage: createMongoStorage(client.db('tenant-control')) });

await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' });
console.log(await client.db('tenant-control').collection('tenants').countDocuments());
// Output: 1`;

/** @snippet js run-alone */
export const storageIndex = `import './db.js';
import { tenant } from './tenant.js';

// Two requests send the same slug at once — only one tenant is created
const results = await Promise.allSettled([
  tenant.addTenant({ name: 'Wayne One', slug: 'wayne' }),
  tenant.addTenant({ name: 'Wayne Two', slug: 'wayne' }),
]);
console.log(results.filter((r) => r.status === 'fulfilled').length);
console.log(results.find((r) => r.status === 'rejected').reason.message);
// Output:
// 1
// [tenant-storage-mongodb] Tenant slug "wayne" already exists`;

/** @snippet js run */
export const mongoosePluginUse = `import './db.js';
import { tenant } from './tenant.js';
import { User } from './models.js';

await tenant.runAsTenant('globex', async () => {
  await User.create({ name: 'Priya', email: 'priya@globex.com' });
  console.log(await User.find({}, { _id: 0, name: 1 }).lean()); // Acme's Rahul is not shown
});
// Output: [ { name: 'Priya' } ]`;

/** @snippet js run */
export const mongooseBulkWrite = `import './db.js';
import { tenant } from './tenant.js';
import { User } from './models.js';

// Globex changes every user's email — bulkWrite also stays inside Globex
await tenant.runAsTenant('globex', async () => {
  await User.bulkWrite([{ updateMany: { filter: {}, update: { $set: { email: 'team@globex.com' } } } }]);
});

const rahul = await tenant.runAsTenant('acme', async () => await User.findOne({ name: 'Rahul' }).lean());
console.log(rahul.email);
// Output: rahul@acme.com`;

// ─── tenant-prisma + tenant-storage-prisma ──────────────────────────────────
// `@snippet js prisma-run` = executed in order on a real Prisma client (SQLite) by
// packages/tenant-prisma/src/__tests__/docs-snippets.sqlite.test.ts.

/** @snippet js prisma-run */
export const prismaScoped = `import { db } from './db.js';
import { tenant } from './tenant.js';

// Create a user in Acme — tenantId is set for you
await tenant.runAsTenant('acme', async () => {
  await db.user.create({ data: { name: 'Rahul', email: 'rahul@acme.com' } });
});

// Each tenant sees only its own users
for (const slug of ['acme', 'globex']) {
  await tenant.runAsTenant(slug, async () => {
    console.log(slug, await db.user.findMany({ select: { name: true } }));
  });
}
// Output:
// acme [ { name: 'Rahul' } ]
// globex []`;

/** @snippet js prisma-run */
export const prismaRefuse = `import { db } from './db.js';
import { tenant } from './tenant.js';

// Acme tries to write data as Globex
await tenant.runAsTenant('acme', async () => {
  const globex = await tenant.getTenant('globex');
  try {
    await db.user.create({ data: { name: 'Fake', email: 'x@x.com', tenantId: globex.id } });
  } catch (err) {
    console.log(err.message.slice(0, 42));
  }
});
// Output: [tenant-prisma] Refusing to write tenantId`;

/** @snippet js prisma-run */
export const prismaById = `import { prisma, db } from './db.js';
import { tenant } from './tenant.js';

// Globex knows Rahul's id — can it read him?
const rahul = await prisma.user.findFirst({ where: { name: 'Rahul' } });
await tenant.runAsTenant('globex', async () => {
  console.log(await db.user.findUnique({ where: { id: rahul.id } }));
});
// Output: null`;

/** @snippet js prisma-run */
export const prismaDelete = `import './db.js';
import { tenant } from './tenant.js';

// Delete Acme and all its data (users, ...) in one call
const result = await tenant.deleteTenant('acme', { deleteData: true });
console.log(result.deletedDocuments);
// Output: 1`;

export const prismaBadgeModel = `model Badge {
  id     Int    @id @default(autoincrement())
  label  String
  userId String
  user   User   @relation(fields: [userId], references: [id])
}`;

/** @snippet js prisma-run */
export const prismaDeleteBlocked = `import { prisma } from './db.js';
import { tenant } from './tenant.js';

// A global table (Badge) points to Globex's user Priya
const globex = await tenant.getTenant('globex');
const priya = await prisma.user.create({ data: { tenantId: globex.id, name: 'Priya', email: 'priya@globex.com' } });
await prisma.badge.create({ data: { label: 'gold', userId: priya.id } });

try {
  await tenant.deleteTenant('globex', { deleteData: true });
} catch (err) {
  console.log(err.code);
}
console.log((await tenant.getTenant('globex')).name);
// Output:
// P2003
// Globex Inc`;

// ─── tenant-prisma: install, run, Prisma versions ───────────────────────────

export const prismaTree = `my-tenant-app/
├── prisma/schema.prisma   tenant tables + your tables
├── db.js                  Prisma client + scoped client
├── tenant.js              multi-tenant setup
└── server.js              Express app`;

export const prismaInstall = `npm install express @prisma/client @node-tenant/tenant-core @node-tenant/tenant-prisma @node-tenant/tenant-storage-prisma
npm install -D prisma`;

export const prismaRun = `npx prisma db push   # creates the tables in PostgreSQL
node server.js`;

export const prisma7Install = `npm install @prisma/adapter-pg dotenv`;

export const prisma7Datasource = `datasource db {
  provider = "postgresql"
}`;

export const prisma7Config = `// prisma.config.ts — Prisma 7: the database URL lives here, not in schema.prisma
import 'dotenv/config';
import { defineConfig, env } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  datasource: { url: env('DATABASE_URL') },
});`;

export const prisma7DbJs = `// db.js — Prisma 7: connects to PostgreSQL through a driver adapter
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { createTenantIdClient } from '@node-tenant/tenant-prisma';

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
export const prisma = new PrismaClient({ adapter }); // for the tenant list (tenant.js)
export const db = createTenantIdClient(prisma);      // for app data — every query sees only the current tenant`;

export const prisma7Run = `npx prisma db push
node --env-file=.env server.js   # Prisma 7 does not read .env by itself`;

// tenant-storage-prisma page. Same text as packages/tenant-storage-prisma/README.md
// (checked on PostgreSQL 16 with the express-prisma-postgres example).

export const storageInstall = `npm install @prisma/client @node-tenant/tenant-core @node-tenant/tenant-storage-prisma
npm install -D prisma`;

export const storagePush = `npx prisma db push`;

export const storageAdd = `import { tenant } from './tenant.js';

// Create a tenant, then read it by its slug
const acme = await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' });
console.log(acme.slug, acme.status);
console.log((await tenant.getTenant('acme')).name);
// Output:
// acme active
// Acme Corp`;

export const storageDuplicate = `import { tenant } from './tenant.js';

// The same slug again — you get an error
try {
  await tenant.addTenant({ name: 'Acme again', slug: 'acme' });
} catch (err) {
  console.log(err.message);
}
// Output: [tenant-core] Tenant slug "acme" already exists`;

export const storageDelete = `import { tenant } from './tenant.js';

// Delete Acme
await tenant.deleteTenant('acme');
console.log(await tenant.getTenant('acme'));
// Output: null`;

// ─── Database support + switching (adapters) ─────────────────────────────────
// `@snippet js adapter-run` = executed by scripts/verify-doc-outputs.mjs inside
// examples/express-any-database, with the connection strings swapped for test databases.

export const installMongo = `npm install @node-tenant/tenant-core @node-tenant/tenant-mongodb mongodb`;
export const installPostgres = `npm install @node-tenant/tenant-core @node-tenant/tenant-postgres pg`;
export const installMysql = `npm install @node-tenant/tenant-core @node-tenant/tenant-mysql mysql2`;
export const installSqlServer = `npm install @node-tenant/tenant-core @node-tenant/tenant-sqlserver mssql`;

/** @snippet js adapter-run */
export const capsMongo = `import { createMongoAdapter } from '@node-tenant/tenant-mongodb';

const adapter = createMongoAdapter({ connection: 'mongodb://localhost:27017/myapp' });
console.log(adapter.displayName, adapter.capabilities);
await adapter.close();
// Output:
// MongoDB {
//   tenantId: true,
//   schema: false,
//   database: true,
//   migrations: 'external'
// }`;

/** @snippet js adapter-run */
export const capsPostgres = `import { createPostgresAdapter } from '@node-tenant/tenant-postgres';

const adapter = createPostgresAdapter({ connection: 'postgres://user:pass@localhost:5432/myapp' });
console.log(adapter.displayName, adapter.capabilities);
await adapter.close();
// Output: PostgreSQL { tenantId: true, schema: true, database: true, migrations: true }`;

/** @snippet js adapter-run */
export const capsMysql = `import { createMysqlAdapter } from '@node-tenant/tenant-mysql';

const adapter = createMysqlAdapter({ connection: 'mysql://user:pass@localhost:3306/myapp' });
console.log(adapter.displayName, adapter.capabilities);
await adapter.close();
// Output: MySQL { tenantId: true, schema: false, database: true, migrations: true }`;

/** @snippet js adapter-run */
export const capsSqlServer = `import { createSqlServerAdapter } from '@node-tenant/tenant-sqlserver';

const adapter = createSqlServerAdapter({ connection: 'mssql://user:pass@localhost:1433/myapp?encrypt=false' });
console.log(adapter.displayName, adapter.capabilities);
await adapter.close();
// Output: SQL Server { tenantId: true, schema: true, database: true, migrations: true }`;

/** @snippet js adapter-run */
export const unsupportedStrategy = `import { createTenant } from '@node-tenant/tenant-core';
import { createMysqlAdapter } from '@node-tenant/tenant-mysql';

try {
  createTenant({
    strategy: 'schema', // on MySQL, schema = database, so this does not work
    resolver: 'subdomain',
    adapter: createMysqlAdapter({ connection: 'mysql://user:pass@localhost:3306/myapp' }),
  });
} catch (err) {
  console.log(err.message);
}
// Output: MySQL does not support the 'schema' strategy (MySQL schemas are databases). Use strategy: 'tenantId' or 'database'. See: https://node-tenant.com/docs/database-support`;

/** @snippet js adapter-run */
export const dataApi = `import { createTenant } from '@node-tenant/tenant-core';
import { createPostgresAdapter } from '@node-tenant/tenant-postgres';

const tenant = createTenant({
  strategy: 'tenantId',
  resolver: 'subdomain',
  adapter: createPostgresAdapter({ connection: 'postgres://user:pass@localhost:5432/myapp' }),
});

await tenant.ensureTenant({ name: 'Acme Corp', slug: 'acme' });
await tenant.runAsTenant('acme', async () => {
  await tenant.db('notes').insert({ text: 'Hello', done: false });
  console.log(await tenant.db('notes').count({ done: false }));
  await tenant.db('notes').delete({}); // clean up the demo
});
await tenant.close();
// Output: 1`;

/** @snippet js adapter-run */
export const migrateSchema = `import { createTenant } from '@node-tenant/tenant-core';
import { createPostgresAdapter } from '@node-tenant/tenant-postgres';

const tenant = createTenant({
  strategy: 'schema', // each tenant gets its own schema: tenant_acme, tenant_globex, ...
  resolver: 'subdomain',
  adapter: createPostgresAdapter({
    connection: 'postgres://user:pass@localhost:5432/myapp',
    migrationsFolder: './migrations',
  }),
});

const globex = await tenant.ensureTenant({ name: 'Globex Inc', slug: 'globex' });
await tenant.migrate('globex'); // running it again runs only new files
console.log('migrated', globex.slug, globex.strategy);
await tenant.close();
// Output: migrated globex schema`;

export const switchingTry = `# Same curl commands, same answers — on MongoDB or PostgreSQL
curl -X POST http://localhost:3000/tenants -H "content-type: application/json" -d '{"name":"Acme Corp","slug":"acme"}'
# Output: {"name":"Acme Corp","slug":"acme"}

curl -X POST http://acme.localhost:3000/users -H "content-type: application/json" -d '{"name":"Rahul","email":"rahul@acme.com"}'
# Output: {"name":"Rahul","email":"rahul@acme.com"}

curl http://acme.localhost:3000/users
# Output: [{"name":"Rahul","email":"rahul@acme.com"}]`;

// ── SQL adapter package pages (tenant-postgres / tenant-mysql / tenant-sqlserver) ──
// Not tagged @snippet: they need a live database (and pg / mysql2 / mssql), so they are
// kept close to the verified adapter-run snippets above instead.

export const setupPostgres = `// tenant.js — your whole multi-tenant setup
import { createTenant } from '@node-tenant/tenant-core';
import { createPostgresAdapter } from '@node-tenant/tenant-postgres';

export const tenant = createTenant({
  strategy: 'tenantId', // or 'schema' or 'database'
  resolver: 'subdomain',
  adapter: createPostgresAdapter({
    connection: process.env.DATABASE_URL ?? 'postgres://localhost:5432/myapp',
    migrationsFolder: './migrations',
  }),
});`;

export const setupMysql = `// tenant.js — your whole multi-tenant setup
import { createTenant } from '@node-tenant/tenant-core';
import { createMysqlAdapter } from '@node-tenant/tenant-mysql';

export const tenant = createTenant({
  strategy: 'tenantId', // or 'database' (MySQL has no 'schema')
  resolver: 'subdomain',
  adapter: createMysqlAdapter({
    connection: process.env.DATABASE_URL ?? 'mysql://localhost:3306/myapp',
    migrationsFolder: './migrations',
  }),
});`;

export const setupSqlServer = `// tenant.js — your whole multi-tenant setup
import { createTenant } from '@node-tenant/tenant-core';
import { createSqlServerAdapter } from '@node-tenant/tenant-sqlserver';

export const tenant = createTenant({
  strategy: 'tenantId', // or 'schema' or 'database'
  resolver: 'subdomain',
  adapter: createSqlServerAdapter({
    connection: process.env.DATABASE_URL ?? 'mssql://localhost:1433/myapp?encrypt=false',
    migrationsFolder: './migrations',
  }),
});`;

export const migrateMysqlDatabase = `import { createTenant } from '@node-tenant/tenant-core';
import { createMysqlAdapter } from '@node-tenant/tenant-mysql';

const tenant = createTenant({
  strategy: 'database', // each tenant gets its own database: tenant_acme, tenant_globex, ...
  resolver: 'subdomain',
  adapter: createMysqlAdapter({
    connection: 'mysql://user:pass@localhost:3306/myapp',
    migrationsFolder: './migrations',
  }),
});

await tenant.ensureTenant({ name: 'Globex Inc', slug: 'globex' }); // CREATE DATABASE tenant_globex
await tenant.migrate('globex'); // migrations/*.sql, only new files
await tenant.migrateAll(); // for every tenant
await tenant.close();`;

export const migrateSqlServerSchema = `import { createTenant } from '@node-tenant/tenant-core';
import { createSqlServerAdapter } from '@node-tenant/tenant-sqlserver';

const tenant = createTenant({
  strategy: 'schema', // each tenant gets its own schema: [tenant_acme], [tenant_globex], ...
  resolver: 'subdomain',
  adapter: createSqlServerAdapter({
    connection: 'mssql://user:pass@localhost:1433/myapp?encrypt=false',
    migrationsFolder: './migrations',
  }),
});

await tenant.ensureTenant({ name: 'Globex Inc', slug: 'globex' }); // CREATE SCHEMA [tenant_globex]
await tenant.migrate('globex'); // CREATE TABLE invoices ... lands in [tenant_globex]
await tenant.close();`;

export const rawPostgres = `import { createTenant } from '@node-tenant/tenant-core';
import { createPostgresAdapter } from '@node-tenant/tenant-postgres';

const adapter = createPostgresAdapter({ connection: 'postgres://user:pass@localhost:5432/myapp' });
const tenant = createTenant({ strategy: 'schema', resolver: 'subdomain', adapter });

const acme = await tenant.ensureTenant({ name: 'Acme Corp', slug: 'acme' });
const pool = await adapter.switchTo(acme); // pg Pool, search_path = tenant_acme
const { rows } = await pool.query('SELECT * FROM invoices WHERE amount > $1', [100]);`;

export const rawMysql = `import { createTenant } from '@node-tenant/tenant-core';
import { createMysqlAdapter } from '@node-tenant/tenant-mysql';

const adapter = createMysqlAdapter({ connection: 'mysql://user:pass@localhost:3306/myapp' });
const tenant = createTenant({ strategy: 'database', resolver: 'subdomain', adapter });

const acme = await tenant.ensureTenant({ name: 'Acme Corp', slug: 'acme' });
const pool = await adapter.switchTo(acme); // mysql2/promise Pool on database tenant_acme
const [rows] = await pool.query('SELECT * FROM invoices WHERE amount > ?', [100]);`;

export const rawSqlServer = `import { createTenant } from '@node-tenant/tenant-core';
import { createSqlServerAdapter } from '@node-tenant/tenant-sqlserver';

const adapter = createSqlServerAdapter({ connection: 'mssql://user:pass@localhost:1433/myapp?encrypt=false' });
const tenant = createTenant({ strategy: 'schema', resolver: 'subdomain', adapter });

const acme = await tenant.ensureTenant({ name: 'Acme Corp', slug: 'acme' });
const pool = await adapter.switchTo(acme); // mssql ConnectionPool on the main database
const result = await pool.request()
  .input('min', 100)
  .query('SELECT * FROM [tenant_acme].[invoices] WHERE amount > @min'); // you write the schema name yourself
console.log(result.recordset);`;

// ─── tenant-ai ───────────────────────────────────────────────────────────────
// `@snippet js ai-file`  = saved as a file (name = first comment line) in
//   packages/tenant-ai/test/docs-harness, next to the quick start's db.js / models.js / tenant.js.
// `@snippet js ai-run`   = RUN there in this order on a real MongoDB; what it prints must equal
//   its `// Output:` (packages/tenant-ai/src/__tests__/docs-snippets.test.ts).
// `@snippet js ai-check` = needs a real AI account or server, so it is not run: the test parses it
//   and checks that every name it imports exists in that package (or subpath).
// The harness starts like the quick start: tenants acme + globex, user Rahul in acme.

export const aiTree = `my-tenant-app/
├── db.js         from the quick start
├── models.js     from the quick start
├── tenant.js     from the quick start
├── server.js     from the quick start (you add one route)
├── ai.js         NEW: the AI gateway
└── test-llm.js   NEW: a pretend AI, for trying without an AI account`;

export const aiInstall = `npm install @node-tenant/ai@beta`;

/** @snippet js ai-file */
export const aiJs = `// ai.js — the AI gateway. List the models the AI may read.
import { createTenantAI } from '@node-tenant/ai';
import { tenant } from './tenant.js';
import { User } from './models.js';

export const ai = createTenantAI({ tenant, models: [User] });`;

/** @snippet js ai-run */
export const aiPreview = `import './db.js';
import { ai } from './ai.js';

console.log(ai.preview());
// Output:
// tenant-ai preview — what the AI can see
//
// User  (needs 'read' permission)
//   fields:    name:string, email:string, id:id
//   relations: (none)
//   hidden:    tenantId, __v
//
// limits: maxRows 50, maxJoinDepth 2, maxGroupBy 2, timeout 5000ms, maxFilters 10, maxIterations 5
// rate limits: per tenant 120 per 60s, per user 30 per 60s
// tool: query_data (read-only). No raw queries. No writes. Tenant comes from the request, never from the AI.`;

/** @snippet js ai-run */
export const aiQuery = `import './db.js';
import { tenant } from './tenant.js';
import { ai } from './ai.js';

const user = { id: 'admin-1', permission: 'read' }; // in your app: from your login
const result = await tenant.runAsTenant('acme', () =>
  ai.query({ model: 'User', select: ['name', 'email'] }, { user }),
);
console.log(result.rows);
// Output: [ { name: 'Rahul', email: 'rahul@acme.com' } ]`;

/** @snippet js ai-file */
export const aiTestLlm = `// test-llm.js — a pretend AI, so you can try @node-tenant/ai without an AI account.
// Round 1: it asks the gateway for the user names. Round 2: it answers from the data.
export async function testLLM({ messages }) {
  const last = messages[messages.length - 1];
  if (last.role !== 'tool') {
    return { toolCalls: [{ id: 'call-1', name: 'query_data', arguments: { model: 'User', select: ['name'] } }] };
  }
  const data = JSON.parse(last.content); // what the gateway sent back
  const names = data.result.rows.map((u) => u.name);
  return { text: 'Users: ' + names.join(', ') };
}`;

/** @snippet js ai-run */
export const aiAsk = `import './db.js';
import { tenant } from './tenant.js';
import { ai } from './ai.js';
import { testLLM } from './test-llm.js';

const user = { id: 'admin-1', permission: 'read' };
const answer = await tenant.runAsTenant('acme', () =>
  ai.ask('Who are our users?', { llm: testLLM, user }),
);
console.log(answer);
// Output: Users: Rahul`;

export const aiInstallOpenai = `npm install openai`;

/** @snippet js ai-check */
export const aiServerRoute = `// server.js — add this route AFTER app.use(tenant.middleware())
import OpenAI from 'openai';
import { openaiLLM } from '@node-tenant/ai/openai';
import { ai } from './ai.js';

// new OpenAI() reads OPENAI_API_KEY from the environment
const llm = openaiLLM({ client: new OpenAI(), model: 'gpt-5' });

// FOR TRYING IT ONLY: signs every request in as an Acme user. Replace it with your real login.
if (process.env.NODE_ENV !== 'production') {
  const acme = await tenant.getTenant('acme');
  app.use((req, res, next) => {
    req.user = { id: 'demo-user', tenantId: acme.id, role: 'member' };
    next();
  });
}

app.post('/ask', async (req, res) => {
  // Anyone can type another subdomain or header. Check the logged-in user belongs to THIS tenant.
  // (req.user comes from YOUR login; tenant is already imported in server.js)
  if (!req.user || req.user.tenantId !== tenant.current().id) {
    return res.status(403).json({ error: 'FORBIDDEN' });
  }
  // The user comes from YOUR login, never from the request body
  const user = { id: req.user.id, permission: req.user.role === 'admin' ? 'admin' : 'read' };
  try {
    const answer = await ai.ask(req.body.question, { llm, user });
    res.json({ answer });
  } catch (err) {
    res.status(400).json({ error: err.code });
  }
});`;

export const aiCurl = `# The demo login above signs you in as an Acme user
curl -X POST http://acme.localhost:3000/ask -H "content-type: application/json" -d '{"question":"Who are our users?"}'
# Output (a real AI words it its own way): {"answer":"Acme has one user: Rahul (rahul@acme.com)."}

# The same user on Globex's subdomain is refused
curl -X POST http://globex.localhost:3000/ask -H "content-type: application/json" -d '{"question":"Who are our users?"}'
# Output: {"error":"FORBIDDEN"}`;

/** @snippet js ai-check */
export const aiAnthropic = `// npm install @anthropic-ai/sdk
import Anthropic from '@anthropic-ai/sdk';
import { anthropicLLM } from '@node-tenant/ai/anthropic';

// new Anthropic() reads ANTHROPIC_API_KEY
const llm = anthropicLLM({ client: new Anthropic(), model: 'claude-opus-5-5' });`;

/** @snippet js ai-check */
export const aiGemini = `// npm install @google/genai
import { GoogleGenAI } from '@google/genai';
import { geminiLLM } from '@node-tenant/ai/gemini';

// new GoogleGenAI({}) reads GEMINI_API_KEY
const llm = geminiLLM({ client: new GoogleGenAI({}), model: 'gemini-2.5-pro' });`;

/** @snippet js ai-check */
export const aiLocal = `// A local model with Ollama (or vLLM, LM Studio): they speak the OpenAI format
import OpenAI from 'openai';
import { openaiLLM } from '@node-tenant/ai/openai';

const client = new OpenAI({ baseURL: 'http://localhost:11434/v1', apiKey: 'ollama' });
const llm = openaiLLM({ client, model: 'llama3.1' });`;

// ─── tenant-ai: security model ──────────────────────────────────────────────

/** @snippet js ai-run */
export const aiGlobexUser = `import './db.js';
import { tenant } from './tenant.js';
import { User } from './models.js';

// Give Globex a user too, so we can try to steal it
await tenant.runAsTenant('globex', () => User.create({ name: 'Sam', email: 'sam@globex.com' }));
console.log('added');
// Output: added`;

/** @snippet js ai-run */
export const aiAttack = `import './db.js';
import { tenant } from './tenant.js';
import { ai } from './ai.js';

const user = { id: 'admin-1', permission: 'read' };
const globex = await tenant.getTenant('globex');

// The request is for Acme. A fooled (or hostile) AI tries to read Globex's users.
const attacks = [
  { model: 'User', tenantId: globex.id },
  { model: 'User', filters: [{ field: 'tenantId', op: 'eq', value: globex.id }] },
  { model: 'User', filters: [{ field: 'email', op: 'contains', value: 'globex' }] },
];
for (const plan of attacks) {
  try {
    const r = await tenant.runAsTenant('acme', () => ai.query(plan, { user }));
    console.log('rows:', r.rows.length);
  } catch (err) {
    console.log('refused:', err.code);
  }
}
// Output:
// refused: INVALID_PLAN
// refused: INVALID_PLAN
// rows: 0`;

/** @snippet js ai-run */
export const aiNoTenant = `import './db.js';
import { ai } from './ai.js';

// No runAsTenant and no request: there is no tenant, so nothing runs
try {
  await ai.query({ model: 'User' }, { user: { id: 'admin-1', permission: 'read' } });
} catch (err) {
  console.log(err.code);
}
// Output: NO_TENANT`;

/** @snippet js ai-run */
export const aiAudit = `import './db.js';
import { tenant } from './tenant.js';

const acme = await tenant.getTenant('acme');
const logs = await tenant.storage.listAuditLogs(acme.id, 3); // newest first
for (const log of logs) {
  console.log(log.action, log.metadata.outcome, log.metadata.code ?? '-');
}
// Output:
// ai.query accepted -
// ai.query rejected INVALID_PLAN
// ai.query rejected INVALID_PLAN`;

// ─── tenant-ai: hide and redact ─────────────────────────────────────────────

/** @snippet js ai-run */
export const aiHide = `import './db.js';
import { createTenantAI } from '@node-tenant/ai';
import { tenant } from './tenant.js';
import { User } from './models.js';

const ai = createTenantAI({ tenant, models: [User], hide: ['User.email'] });
console.log(ai.preview().split('\\n')[3]);
// Output:   fields:    name:string, id:id`;

/** @snippet js ai-run */
export const aiRedact = `import './db.js';
import { createTenantAI } from '@node-tenant/ai';
import { tenant } from './tenant.js';
import { User } from './models.js';

const user = { id: 'admin-1', permission: 'read' };
const plan = { model: 'User', select: ['name', 'email'] };
const read = (ai) => tenant.runAsTenant('acme', () => ai.query(plan, { user }));

const masked = await read(createTenantAI({ tenant, models: [User], redact: ['email'] }));
const hashed = await read(createTenantAI({ tenant, models: [User], redact: { email: 'hash' } }));
const dropped = await read(createTenantAI({ tenant, models: [User], redact: { email: 'drop' } }));

console.log(masked.rows[0]);
console.log(hashed.rows[0].email.startsWith('hash:'));
console.log(dropped.rows[0]);
// Output:
// { name: 'Rahul', email: '[redacted]' }
// true
// { name: 'Rahul' }`;

/** @snippet js ai-run */
export const aiDetectPii = `import './db.js';
import mongoose from 'mongoose';
import { tenantIdPlugin } from '@node-tenant/tenant-mongoose';
import { createTenantAI } from '@node-tenant/ai';
import { tenant } from './tenant.js';

// A support-ticket model: customers type anything into "body"
const ticketSchema = new mongoose.Schema({ subject: String, body: String });
ticketSchema.plugin(tenantIdPlugin);
const Ticket = mongoose.model('Ticket', ticketSchema);

const ai = createTenantAI({ tenant, models: [Ticket], detectPII: true });
const user = { id: 'admin-1', permission: 'read' };
const r = await tenant.runAsTenant('acme', async () => {
  await Ticket.create({ subject: 'Refund', body: 'Mail me at sara@mail.com or call +91 98765 43210' });
  return ai.query({ model: 'Ticket', select: ['body'] }, { user });
});
console.log(r.rows[0].body);
console.log(r.redacted);
// Output:
// Mail me at [redacted:email] or call [redacted:phone]
// [ 'Ticket.body:email', 'Ticket.body:phone' ]`;

// ─── tenant-ai: definitions ─────────────────────────────────────────────────

/** @snippet js ai-run */
export const aiDefinitions = `import './db.js';
import { createTenantAI } from '@node-tenant/ai';
import { tenant } from './tenant.js';
import { User } from './models.js';

const ai = createTenantAI({
  tenant,
  models: [User],
  definitions: {
    'company user': 'User where email contains "@acme.com"',
  },
});
const user = { id: 'admin-1', permission: 'read' };
const r = await tenant.runAsTenant('acme', () =>
  ai.query({ definition: 'company user', count: true }, { user }),
);
console.log(r.count);
// Output: 1`;

/** @snippet js ai-run */
export const aiDefinitionBad = `import './db.js';
import { createTenantAI } from '@node-tenant/ai';
import { tenant } from './tenant.js';
import { User } from './models.js';

try {
  createTenantAI({ tenant, models: [User], definitions: { 'globex users': 'User where tenantId = "globex"' } });
} catch (err) {
  console.log(err.code);
}
// Output: CONFIG`;

// ─── tenant-ai: knowledge search ────────────────────────────────────────────

/** @snippet js ai-run */
export const aiKnowledge = `import './db.js';
import { createTenantAI, createTenantKnowledge } from '@node-tenant/ai';
import { tenant } from './tenant.js';
import { User } from './models.js';

// A pretend embedding (counts letters), so this runs without an AI account
const embed = async (texts) =>
  texts.map((t) => [...'abcdefghijklmnopqrstuvwxyz'].map((c) => t.toLowerCase().split(c).length - 1));

const knowledge = createTenantKnowledge({ tenant, embed });
await tenant.runAsTenant('acme', () => knowledge.ingest({ source: 'refunds.md', text: 'Acme refunds within 30 days.' }));
await tenant.runAsTenant('globex', () => knowledge.ingest({ source: 'secret.md', text: 'Globex refunds within 7 days.' }));

const ai = createTenantAI({ tenant, models: [User], knowledge });
const user = { id: 'admin-1', permission: 'read' };
const hits = await tenant.runAsTenant('acme', () => ai.search('Globex refunds within 7 days', { user }));
console.log(hits.map((h) => h.source + ': ' + h.text));
// Output: [ 'refunds.md: Acme refunds within 30 days.' ]`;

/** @snippet js ai-check */
export const aiKnowledgeProd = `import mongoose from 'mongoose';
import OpenAI from 'openai';
import { createMongooseKnowledgeStore, createTenantKnowledge } from '@node-tenant/ai';
import { tenant } from './tenant.js';

// Chunks live in your MongoDB. The store filters by tenant INSIDE the query.
const chunkSchema = new mongoose.Schema({
  tenantId: { type: String, required: true, index: true },
  source: String,
  permission: String,
  tags: [String],
  text: String,
  vector: [Number],
  createdAt: { type: Date, default: Date.now },
});
const KnowledgeChunk = mongoose.model('KnowledgeChunk', chunkSchema);

const openai = new OpenAI();
const embed = async (texts) => {
  const res = await openai.embeddings.create({ model: 'text-embedding-3-small', input: texts });
  return res.data.map((d) => d.embedding);
};

export const knowledge = createTenantKnowledge({ tenant, embed, store: createMongooseKnowledgeStore(KnowledgeChunk) });`;

// ─── tenant-ai: write actions ───────────────────────────────────────────────
// These change data, so they run LAST.

/** @snippet js ai-run */
export const aiPropose = `import './db.js';
import { createTenantAI } from '@node-tenant/ai';
import { tenant } from './tenant.js';
import { User } from './models.js';

const ai = createTenantAI({ tenant, models: [User], writes: { allow: { User: { update: ['name'] } } } });
const manager = { id: 'manager-1', permission: 'write' };

await tenant.runAsTenant('acme', async () => {
  const rahul = await User.findOne({ name: 'Rahul' });
  // This is what the AI's propose_change tool does:
  const action = await ai.propose({ model: 'User', action: 'update', id: rahul.id, values: { name: 'Rahul Sharma' } }, { user: manager });
  console.log(action.status, (await User.findById(rahul.id)).name);

  // A person clicks "Approve" in your app:
  const done = await ai.approve(action.id, { user: manager });
  console.log(done.status, (await User.findById(rahul.id)).name);
});
// Output:
// pending Rahul
// executed Rahul Sharma`;

/** @snippet js ai-run */
export const aiApproveOtherTenant = `import './db.js';
import { createTenantAI } from '@node-tenant/ai';
import { tenant } from './tenant.js';
import { User } from './models.js';

const ai = createTenantAI({ tenant, models: [User], writes: { allow: { User: { update: ['name'] } } } });
const manager = { id: 'manager-1', permission: 'write' };

const action = await tenant.runAsTenant('acme', async () => {
  const user = await User.findOne({ name: 'Rahul Sharma' });
  return ai.propose({ model: 'User', action: 'update', id: user.id, values: { name: 'Hacked' } }, { user: manager });
});
try {
  await tenant.runAsTenant('globex', () => ai.approve(action.id, { user: manager }));
} catch (err) {
  console.log(err.code);
}
// Output: NOT_FOUND`;

// ─── tenant-ai: MCP and production ──────────────────────────────────────────

/** @snippet js ai-check */
export const aiMcp = `// mcp.js — an MCP endpoint for AI agents (Claude Desktop, IDEs, ...)
// npm install @modelcontextprotocol/sdk
import http from 'node:http';
import './db.js';
import { createTenantAIMcpHttpHandler } from '@node-tenant/ai/mcp';
import { tenant } from './tenant.js';
import { ai } from './ai.js';
import { findApiKey } from './api-keys.js'; // YOUR table: each key belongs to ONE tenant and user

const mcp = createTenantAIMcpHttpHandler({
  ai,
  tenant,
  allowedOrigins: ['https://app.example.com'],
  authenticate: async (req) => {
    const key = await findApiKey(req.headers.authorization); // runs on EVERY request
    if (!key) return null; // → 401
    return { tenant: key.tenantSlug, user: { id: key.userId, permission: 'read' }, scopes: ['tenant-ai:read'] };
  },
});

http.createServer(mcp.handle).listen(3001);`;

/** @snippet js ai-check */
export const aiProduction = `// ai.js — production setup
import mongoose from 'mongoose';
import { tenantIdPlugin } from '@node-tenant/tenant-mongoose';
import { createTenantAI } from '@node-tenant/ai';
import { tenant } from './tenant.js';

// 1. A second connection with a database user that can ONLY read
const readOnly = mongoose.createConnection(process.env.MONGO_READONLY_URI);
const userSchema = new mongoose.Schema({ name: String, email: String });
userSchema.plugin(tenantIdPlugin);
const User = readOnly.model('User', userSchema);

export const ai = createTenantAI({
  tenant,
  models: [User],
  readOnlyConnection: true,                // you promise step 1; production refuses to start without it
  auditHashKey: process.env.AI_AUDIT_KEY, // same audit hashes after a restart
  redact: { email: 'hash' },
  detectPII: true,
});`;

// ─── MongoDB: which package? (tenant-mongoose vs tenant-mongodb) ─────────────
// Both run against a real MongoDB in scripts/verify-doc-outputs.mjs (adapter-run).

export const installMongooseOnly = `npm install @node-tenant/tenant-core @node-tenant/tenant-mongoose @node-tenant/tenant-storage-mongodb mongoose`;
export const installMongodbOnly = `npm install @node-tenant/tenant-core @node-tenant/tenant-mongodb mongodb`;
export const installMongoBoth = `npm install @node-tenant/tenant-core @node-tenant/tenant-mongodb @node-tenant/tenant-mongoose mongodb mongoose`;

/** @snippet js adapter-run */
export const mongoUseBoth = `import mongoose from 'mongoose';
import { createTenant } from '@node-tenant/tenant-core';
import { createMongoAdapter } from '@node-tenant/tenant-mongodb';
import { tenantIdPlugin } from '@node-tenant/tenant-mongoose';

const url = 'mongodb://localhost:27017/myapp';
await mongoose.connect(url);

// tenant-mongodb: the tenant list, tenant.db() and the strategies
const tenant = createTenant({ strategy: 'tenantId', resolver: 'subdomain', adapter: createMongoAdapter({ connection: url }) });

// tenant-mongoose: your Mongoose models
const userSchema = new mongoose.Schema({ name: String });
userSchema.plugin(tenantIdPlugin);
const User = mongoose.model('User', userSchema);

await tenant.ensureTenant({ name: 'Acme Corp', slug: 'acme' });
await tenant.runAsTenant('acme', async () => {
  await User.create({ name: 'Rahul' });               // a Mongoose model
  await tenant.db('notes').insert({ text: 'Hello' }); // the common data API
  console.log(await User.countDocuments(), await tenant.db('notes').count());
});
await tenant.close();
await mongoose.disconnect();
// Output: 1 1`;

/** @snippet js adapter-run */
export const mongoDatabasePerTenant = `import mongoose from 'mongoose';
import { createTenant } from '@node-tenant/tenant-core';
import { createMongoAdapter } from '@node-tenant/tenant-mongodb';
import { createConnectionPool, useTenantModel } from '@node-tenant/tenant-mongoose';

const url = 'mongodb://localhost:27017/myapp';
const prefix = 'myapp_'; // use the SAME prefix in both packages

// tenant-mongodb creates and drops one database per tenant: myapp_<slug>
const tenant = createTenant({
  strategy: 'database',
  resolver: 'subdomain',
  adapter: createMongoAdapter({ connection: url, dbPrefix: prefix }),
});
// tenant-mongoose opens a Mongoose connection to that same database
const getConnection = createConnectionPool(url, prefix);
const userSchema = new mongoose.Schema({ name: String });

await tenant.ensureTenant({ name: 'Globex Inc', slug: 'globex' });
await tenant.runAsTenant('globex', async () => {
  const User = useTenantModel('User', userSchema, getConnection);
  await User.create({ name: 'Priya' });
  console.log(User.db.name, await User.countDocuments());
});

await getConnection('globex').close();
await tenant.deleteTenant('globex'); // clean up the demo: this also drops myapp_globex
await tenant.close();
// Output: myapp_globex 1`;

// ─── Organizations: one company, many websites ─────────────────────────────────
// All adapter-run: verify-doc-outputs.mjs RUNS them on a real MongoDB.

/** @snippet js adapter-run */
export const orgCreate = `import { createTenant } from '@node-tenant/tenant-core';
import { createMongoAdapter } from '@node-tenant/tenant-mongodb';

const tenant = createTenant({ adapter: createMongoAdapter({ connection: 'mongodb://localhost:27017/myapp' }) });

// One company (organization) ...
const acme = await tenant.manager.createOrganization({ name: 'Acme Group', slug: 'acme_group' });
// ... with two websites (tenants)
await tenant.addTenant({ name: 'Acme India', slug: 'acme_india', organizationId: acme.id });
await tenant.addTenant({ name: 'Acme USA', slug: 'acme_usa', organizationId: acme.id });

const sites = await tenant.manager.getTenantsForOrg(acme.id);
console.log(sites.map((t) => t.slug));

// Later: find the organization by its slug
const found = await tenant.manager.getOrganizationBySlug('acme_group');
console.log(found.name);
await tenant.close();
// Output:
// [ 'acme_india', 'acme_usa' ]
// Acme Group`;

/** @snippet js adapter-run */
export const orgAttach = `import { createTenant } from '@node-tenant/tenant-core';
import { createMongoAdapter } from '@node-tenant/tenant-mongodb';

const tenant = createTenant({ adapter: createMongoAdapter({ connection: 'mongodb://localhost:27017/myapp' }) });
const zen = await tenant.manager.createOrganization({ name: 'Zen Group', slug: 'zen_group' });
const shop = await tenant.addTenant({ name: 'Zen Shop', slug: 'zen_shop' }); // no organization yet

await tenant.manager.attachTenant(shop.id, zen.id);
console.log((await tenant.manager.getTenantsForOrg(zen.id)).length);

await tenant.manager.detachTenant(shop.id);
console.log((await tenant.manager.getTenantsForOrg(zen.id)).length);
await tenant.close();
// Output:
// 1
// 0`;

/** @snippet js adapter-run */
export const orgDelete = `import { createTenant } from '@node-tenant/tenant-core';
import { createMongoAdapter } from '@node-tenant/tenant-mongodb';

const tenant = createTenant({ adapter: createMongoAdapter({ connection: 'mongodb://localhost:27017/myapp' }) });
const kite = await tenant.manager.createOrganization({ name: 'Kite Group', slug: 'kite_group' });
const web = await tenant.addTenant({ name: 'Kite Web', slug: 'kite_web', organizationId: kite.id });

try {
  await tenant.manager.deleteOrganization(kite.id); // still has a tenant → refused
} catch (err) {
  console.log(err.name);
}

await tenant.manager.deleteOrganization(kite.id, { detachTenants: true });
const after = await tenant.getTenant(web.id);
console.log(after.slug, after.organizationId);
await tenant.close();
// Output:
// OrganizationNotEmptyError
// kite_web undefined`;

/** @snippet js adapter-run */
export const orgSwitch = `import { createTenant } from '@node-tenant/tenant-core';
import { createMongoAdapter } from '@node-tenant/tenant-mongodb';

const admins = new Set(); // YOUR app decides who is an admin (your users table, your auth)

const tenant = createTenant({
  adapter: createMongoAdapter({ connection: 'mongodb://localhost:27017/myapp' }),
  orgAccess: {
    getRole: async (userId, organizationId) => (admins.has(userId + '@' + organizationId) ? 'orgAdmin' : null),
    secret: 'replace-me-with-a-long-random-secret-from-env',
  },
});

const nova = await tenant.manager.createOrganization({ name: 'Nova Group', slug: 'nova_group' });
await tenant.addTenant({ name: 'Nova India', slug: 'nova_india', organizationId: nova.id });
await tenant.addTenant({ name: 'Nova USA', slug: 'nova_usa', organizationId: nova.id });
admins.add('rahul@' + nova.id);

// Which websites may Rahul manage?
console.log((await tenant.listMyTenants('rahul')).map((t) => t.slug));

// Switch to ONE website → a signed token. Every request checks it again.
const { token } = await tenant.switchTenant('rahul', 'nova_india');
const check = await tenant.verifySwitch({ userId: 'rahul', token });
console.log(check.ok, check.context.slug);

// Someone else cannot use Rahul's token
console.log((await tenant.verifySwitch({ userId: 'priya', token })).reason);
await tenant.close();
// Output:
// [ 'nova_india', 'nova_usa' ]
// true nova_india
// user_mismatch`;

/** @snippet js adapter-run */
export const orgSwitchDenied = `import { createTenant, OrgAccessDeniedError } from '@node-tenant/tenant-core';
import { createMongoAdapter } from '@node-tenant/tenant-mongodb';

const tenant = createTenant({
  adapter: createMongoAdapter({ connection: 'mongodb://localhost:27017/myapp' }),
  orgAccess: { getRole: async () => null, secret: 'replace-me-with-a-long-random-secret-from-env' },
});
const rival = await tenant.manager.createOrganization({ name: 'Rival Inc', slug: 'rival_inc' });
const shop = await tenant.addTenant({ name: 'Rival Shop', slug: 'rival_shop', organizationId: rival.id });

try {
  await tenant.switchTenant('rahul', shop.id); // Rahul is not an admin of Rival Inc
} catch (err) {
  console.log(err instanceof OrgAccessDeniedError, err.reason);
}

const [log] = await tenant.storage.listAuditLogs(shop.id);
console.log(log.action, log.actorId, log.metadata.outcome);
await tenant.close();
// Output:
// true not_org_admin
// organization.access.denied rahul denied`;
