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
  anyAppJs, anyTenantMongo, anyTenantPostgres, anyTenantDiff, anyMigration,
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

export const quickStartTry = `# 1. Do tenants (companies) banao
curl -X POST http://localhost:3000/tenants -H "content-type: application/json" -d '{"name":"Acme Corp","slug":"acme"}'
# Output: {"name":"Acme Corp","slug":"acme"}

curl -X POST http://localhost:3000/tenants -H "content-type: application/json" -d '{"name":"Globex Inc","slug":"globex"}'
# Output: {"name":"Globex Inc","slug":"globex"}

# 2. Acme me ek user banao (subdomain "acme" = tenant Acme)
curl -X POST http://acme.localhost:3000/users -H "content-type: application/json" -d '{"name":"Rahul","email":"rahul@acme.com"}'
# Output: {"name":"Rahul","email":"rahul@acme.com"}

# 3. Users padho — har tenant ko sirf apne users dikhte hain
curl http://acme.localhost:3000/users
# Output: [{"name":"Rahul","email":"rahul@acme.com"}]

curl http://globex.localhost:3000/users
# Output: []

# 4. Tenant ke bina request
curl http://localhost:3000/users
# Output: {"error":"Tenant not found"}`;

// ─── What is this? ───────────────────────────────────────────────────────────

export const flowText = `Request             →  Find tenant           →  Filter data                →  Response
acme.myapp.com/users    slug "acme" → Acme       User.find() + { tenantId }    only Acme's users`;

// ─── Which strategy? ─────────────────────────────────────────────────────────

/** @snippet js run */
export const strategyExample = `import './db.js';
import { tenant } from './tenant.js';

const acme = await tenant.getTenant('acme'); // quick start me bana tha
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
  console.log(await User.countDocuments()); // sirf Initech ke users
});
// Output: 1`;

/** @snippet js run */
export const taskShare = `import './db.js';
import { tenant } from './tenant.js';

const acme = await tenant.getTenant('acme');
const initech = await tenant.getTenant('initech');

// Acme apna "report-2026" Initech ko sirf padhne (read) ke liye share karta hai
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

// Ek report 1 ghante ke liye share karo, doosri ka time khatam ho chuka hai
const share = { ownerTenantId: acme.id, targetTenantId: initech.id, resourceType: 'report' };
await tenant.manager.shareResource({ ...share, resourceId: 'live', permission: 'read', expiresAt: new Date(Date.now() + oneHour) });
await tenant.manager.shareResource({ ...share, resourceId: 'old', permission: 'read', expiresAt: new Date(Date.now() - oneHour) });

const check = (resourceId) =>
  tenant.manager.canAccessResource({ tenantId: initech.id, resourceType: 'report', resourceId, required: 'read' });
console.log(await check('live'), await check('old'));
// Output: true false`;

/** @snippet js run */
export const taskDelete = `import './db.js';
import './models.js'; // models load hone chahiye, tabhi unka data bhi hatega
import { tenant } from './tenant.js';

// Tenant aur uska saara data (users, ...) ek saath hatao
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
  storage: mongooseStorage(),   // zaroori — tenant records kahan save honge
  strategy: 'tenantId',         // default: 'tenantId'
  resolver: 'header',           // 'subdomain' | 'domain' | 'path' | 'header' | apna function
  headerName: 'x-tenant-id',    // sirf 'header' resolver ke liye (default 'x-tenant-id')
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

// Kisi bhi function me, request ke andar:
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
  field: 'tenantId', // field ka naam (default 'tenantId')
  strict: true,      // false = tenant ke bina bhi query chalegi (sirf admin models ke liye)
  index: true,       // tenantId par index (default true)
  deleteWithTenant: true, // deleteTenant(..., { deleteData: true }) par is model ka data bhi hatega
});
console.log(Object.keys(auditSchema.paths));
// Output: [ 'action', '_id', 'tenantId' ]`;

/** @snippet js run-alone */
export const mongooseStrict = `import { User } from './models.js';

try {
  await User.find(); // request ke bahar — koi tenant nahi
} catch (err) {
  console.log(err.message.slice(0, 50));
}
// Output: [tenant-mongoose] find() ran without a tenant cont`;

/** @snippet js */
export const mongooseDatabase = `import mongoose from 'mongoose';
import { createConnectionPool, useTenantModel } from '@node-tenant/tenant-mongoose';

// Har tenant ka alag database: tenant_acme, tenant_globex, ...
const getConnection = createConnectionPool('mongodb://127.0.0.1:27017');
const userSchema = new mongoose.Schema({ name: String });

app.get('/users', async (req, res) => {
  const User = useTenantModel('User', userSchema, getConnection); // isi tenant ka DB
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
const databases = createMongoDBDatabaseAdapter({ client }); // har tenant ka alag DB

const tenant = createTenant({
  strategy: 'database',
  resolver: 'subdomain',
  storage: createMongoStorage(client.db('tenant_control')),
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
const tenant = createTenant({ resolver: 'subdomain', storage: createMongoStorage(client.db('tenant_control')) });

await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' });
console.log(await client.db('tenant_control').collection('tenants').countDocuments());
// Output: 1`;

/** @snippet js run-alone */
export const storageIndex = `import './db.js';
import { tenant } from './tenant.js';

// Do requests ek saath same slug bhejein — sirf ek tenant banega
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
  console.log(await User.find({}, { _id: 0, name: 1 }).lean()); // Acme ka Rahul nahi dikhega
});
// Output: [ { name: 'Priya' } ]`;

/** @snippet js run */
export const mongooseBulkWrite = `import './db.js';
import { tenant } from './tenant.js';
import { User } from './models.js';

// Globex sabhi users ka email badalta hai — bulkWrite bhi sirf Globex tak simit hai
await tenant.runAsTenant('globex', async () => {
  await User.bulkWrite([{ updateMany: { filter: {}, update: { $set: { email: 'team@globex.com' } } } }]);
});

const rahul = await tenant.runAsTenant('acme', async () => await User.findOne({ name: 'Rahul' }).lean());
console.log(rahul.email);
// Output: rahul@acme.com`;

// ─── tenant-prisma (PREVIEW, coming soon) ────────────────────────────────────
// `@snippet js prisma-run` = executed in order on a real Prisma client (SQLite) by
// packages/tenant-prisma/src/__tests__/docs-snippets.sqlite.test.ts.

/** @snippet js prisma-run */
export const prismaScoped = `import { db } from './db.js';
import { tenant } from './tenant.js';

// Acme me ek user banao — tenantId apne aap lagega
await tenant.runAsTenant('acme', async () => {
  await db.user.create({ data: { name: 'Rahul', email: 'rahul@acme.com' } });
});

// Har tenant sirf apne users dekhta hai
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

// Acme, Globex ke naam se data likhne ki koshish karta hai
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

// Rahul ki id pata hai — kya Globex usse padh sakta hai?
const rahul = await prisma.user.findFirst({ where: { name: 'Rahul' } });
await tenant.runAsTenant('globex', async () => {
  console.log(await db.user.findUnique({ where: { id: rahul.id } }));
});
// Output: null`;

/** @snippet js prisma-run */
export const prismaDelete = `import './db.js';
import { tenant } from './tenant.js';

// Acme aur uska saara data (users, ...) ek saath hatao
const result = await tenant.deleteTenant('acme', { deleteData: true });
console.log(result.deletedDocuments);
// Output: 1`;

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
    strategy: 'schema', // MySQL me schema = database, isliye ye nahi chalega
    resolver: 'subdomain',
    adapter: createMysqlAdapter({ connection: 'mysql://user:pass@localhost:3306/myapp' }),
  });
} catch (err) {
  console.log(err.message);
}
// Output: MySQL does not support the 'schema' strategy (MySQL schemas are databases). Use strategy: 'tenantId' or 'database'. See: docs/database-support`;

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
  await tenant.db('notes').delete({}); // demo saaf karo
});
await tenant.close();
// Output: 1`;

/** @snippet js adapter-run */
export const migrateSchema = `import { createTenant } from '@node-tenant/tenant-core';
import { createPostgresAdapter } from '@node-tenant/tenant-postgres';

const tenant = createTenant({
  strategy: 'schema', // har tenant ka apna schema: tenant_acme, tenant_globex, ...
  resolver: 'subdomain',
  adapter: createPostgresAdapter({
    connection: 'postgres://user:pass@localhost:5432/myapp',
    migrationsFolder: './migrations',
  }),
});

const globex = await tenant.ensureTenant({ name: 'Globex Inc', slug: 'globex' });
await tenant.migrate('globex'); // dobara chalane par sirf nayi files chalengi
console.log('migrated', globex.slug, globex.strategy);
await tenant.close();
// Output: migrated globex schema`;

export const switchingTry = `# Same curl commands, same answers — MongoDB ho ya PostgreSQL
curl -X POST http://localhost:3000/tenants -H "content-type: application/json" -d '{"name":"Acme Corp","slug":"acme"}'
# Output: {"name":"Acme Corp","slug":"acme"}

curl -X POST http://acme.localhost:3000/users -H "content-type: application/json" -d '{"name":"Rahul","email":"rahul@acme.com"}'
# Output: {"name":"Rahul","email":"rahul@acme.com"}

curl http://acme.localhost:3000/users
# Output: [{"name":"Rahul","email":"rahul@acme.com"}]`;

// ── SQL adapter package pages (tenant-postgres / tenant-mysql / tenant-sqlserver) ──
// Not tagged @snippet: they need a live database (and pg / mysql2 / mssql), so they are
// kept close to the verified adapter-run snippets above instead.

export const setupPostgres = `// tenant.js — yahi aapka poora multi-tenant setup hai
import { createTenant } from '@node-tenant/tenant-core';
import { createPostgresAdapter } from '@node-tenant/tenant-postgres';

export const tenant = createTenant({
  strategy: 'tenantId', // ya 'schema' ya 'database'
  resolver: 'subdomain',
  adapter: createPostgresAdapter({
    connection: process.env.DATABASE_URL ?? 'postgres://localhost:5432/myapp',
    migrationsFolder: './migrations',
  }),
});`;

export const setupMysql = `// tenant.js — yahi aapka poora multi-tenant setup hai
import { createTenant } from '@node-tenant/tenant-core';
import { createMysqlAdapter } from '@node-tenant/tenant-mysql';

export const tenant = createTenant({
  strategy: 'tenantId', // ya 'database' (MySQL me 'schema' nahi hai)
  resolver: 'subdomain',
  adapter: createMysqlAdapter({
    connection: process.env.DATABASE_URL ?? 'mysql://localhost:3306/myapp',
    migrationsFolder: './migrations',
  }),
});`;

export const setupSqlServer = `// tenant.js — yahi aapka poora multi-tenant setup hai
import { createTenant } from '@node-tenant/tenant-core';
import { createSqlServerAdapter } from '@node-tenant/tenant-sqlserver';

export const tenant = createTenant({
  strategy: 'tenantId', // ya 'schema' ya 'database'
  resolver: 'subdomain',
  adapter: createSqlServerAdapter({
    connection: process.env.DATABASE_URL ?? 'mssql://localhost:1433/myapp?encrypt=false',
    migrationsFolder: './migrations',
  }),
});`;

export const migrateMysqlDatabase = `import { createTenant } from '@node-tenant/tenant-core';
import { createMysqlAdapter } from '@node-tenant/tenant-mysql';

const tenant = createTenant({
  strategy: 'database', // har tenant ka apna database: tenant_acme, tenant_globex, ...
  resolver: 'subdomain',
  adapter: createMysqlAdapter({
    connection: 'mysql://user:pass@localhost:3306/myapp',
    migrationsFolder: './migrations',
  }),
});

await tenant.ensureTenant({ name: 'Globex Inc', slug: 'globex' }); // CREATE DATABASE tenant_globex
await tenant.migrate('globex'); // migrations/*.sql, sirf naye files
await tenant.migrateAll(); // har tenant ke liye
await tenant.close();`;

export const migrateSqlServerSchema = `import { createTenant } from '@node-tenant/tenant-core';
import { createSqlServerAdapter } from '@node-tenant/tenant-sqlserver';

const tenant = createTenant({
  strategy: 'schema', // har tenant ka apna schema: [tenant_acme], [tenant_globex], ...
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
  .query('SELECT * FROM [tenant_acme].[invoices] WHERE amount > @min'); // schema naam khud likho
console.log(result.recordset);`;
