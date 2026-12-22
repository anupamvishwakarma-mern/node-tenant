#!/usr/bin/env node
/**
 * Checks the package pages of the docs site: docs/src/content/packages/<name>/*.md.
 *
 * - Runs every js block that has `// Output:` and compares the output.
 * - `<!-- serve -->` before a js block + `<!-- curl -->` before a bash block: starts the app and runs the curls.
 * - Checks every link to a file (and #heading) in this repository.
 * - Every runtime export must be named in api.md.
 *
 * Usage (after `pnpm build`): node scripts/verify-package-docs.mjs tenant-core [more packages]
 *
 * tenant-core and tenant-express need no database. The other packages need an EMPTY, throwaway server:
 *   TENANT_TEST_MONGO_URL=mongodb://127.0.0.1:57017/?replicaSet=rs0   (replica set: one example uses transactions)
 *   TENANT_TEST_PG_URL=postgres://user:pass@127.0.0.1:55432/postgres
 *   TENANT_TEST_MYSQL_URL=mysql://root:pass@127.0.0.1:53306/mysql
 *   TENANT_TEST_MSSQL_URL=mssql://sa:pass@127.0.0.1:51433/master?encrypt=false
 * Every example gets fresh databases, so ALL databases on that server are dropped between examples.
 * The script refuses to start when the server already has databases. No URL = the examples are SKIPPED and counted.
 */
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execFile, spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EXAMPLES = path.join(root, 'examples');
const REPO = 'https://github.com/anupamvishwakarma-mern/node-tenant/blob/main/';
const names = process.argv.slice(2);
if (!names.length) {
  console.error('Usage: node scripts/verify-package-docs.mjs <package> [...]');
  process.exit(2);
}

const read = (f) => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const problems = [];
const queues = {}; // one queue per database server: examples of one server run one after the other
const skipped = [];
let ran = 0;
let links = 0;
let n = 0;

const exec = (cmd, args, cwd, env = {}) =>
  new Promise((resolve) =>
    execFile(cmd, args, { cwd, timeout: 60_000, env: { ...process.env, ...env } }, (err, stdout, stderr) =>
      resolve({ out: stdout.trim(), err: err ? stderr || String(err) : '' }),
    ),
  );
const withTempFile = async (dir, code, fn) => {
  const file = path.join(dir, `.verify-doc-${process.pid}-${++n}.mjs`);
  fs.writeFileSync(file, code);
  try {
    return await fn(file);
  } finally {
    fs.rmSync(file, { force: true });
  }
};

// ─── database servers ────────────────────────────────────────────────────────
const need = (dir, name) => createRequire(path.join(dir, 'package.json'))(name);
const anyDir = path.join(EXAMPLES, 'express-any-database');
const mongoDir = path.join(EXAMPLES, 'express-mongodb-mongoose');
const prismaDir = path.join(EXAMPLES, 'express-prisma-postgres');
const withDb = (url, db) => Object.assign(new URL(url), { pathname: `/${db}` }).href;

/** Each server: list its own databases, drop one, and prepare a fresh state for one example. */
const SERVERS = {
  none: { cwd: mongoDir },
  mongo: {
    env: 'TENANT_TEST_MONGO_URL', cwd: mongoDir, system: ['admin', 'local', 'config'],
    async open(url) {
      const c = await new (need(mongoDir, 'mongodb').MongoClient)(url).connect();
      return { list: async () => (await c.db('admin').admin().listDatabases()).databases.map((d) => d.name), drop: (d) => c.db(d).dropDatabase(), close: () => c.close() };
    },
    adapt: (code, url) => code.replace(/mongodb:\/\/(?:localhost|127\.0\.0\.1):27017(\/\w*)?(\?[^'"`]*)?/g, (_, db = '/', q = '') => {
      const u = withDb(url, db.slice(1));
      return u + (q.includes('maxPoolSize') ? '&maxPoolSize=20' : '');
    }),
    exampleEnv: (url) => ({ MONGO_URI: withDb(url, 'my_tenant_app') }),
    // The docs continue where the 5-Minute Quick Start ends: Acme has the user Rahul, Globex has none.
    state: `import './db.js'; import { tenant } from './tenant.js'; import { User } from './models.js';
await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' }); await tenant.addTenant({ name: 'Globex Inc', slug: 'globex' });
await tenant.runAsTenant('acme', async () => { await User.create({ name: 'Rahul', email: 'rahul@acme.com' }); });`,
  },
  pg: {
    env: 'TENANT_TEST_PG_URL', cwd: anyDir, system: ['postgres', 'template0', 'template1'], create: 'myapp',
    async open(url) {
      const c = new (need(anyDir, 'pg').Client)(url);
      await c.connect();
      return { list: async () => (await c.query('SELECT datname FROM pg_database')).rows.map((r) => r.datname), drop: (d) => c.query(`DROP DATABASE "${d}" WITH (FORCE)`), create: (d) => c.query(`CREATE DATABASE "${d}"`), close: () => c.end() };
    },
    adapt: (code, url) => code.replaceAll('postgres://user:pass@localhost:5432/myapp', withDb(url, 'myapp')),
  },
  mysql: {
    env: 'TENANT_TEST_MYSQL_URL', cwd: anyDir, system: ['mysql', 'sys', 'information_schema', 'performance_schema'], create: 'myapp',
    async open(url) {
      const c = await need(anyDir, 'mysql2/promise').createConnection(url);
      return { list: async () => (await c.query('SHOW DATABASES'))[0].map((r) => r.Database), drop: (d) => c.query(`DROP DATABASE \`${d}\``), create: (d) => c.query(`CREATE DATABASE \`${d}\``), close: () => c.end() };
    },
    adapt: (code, url) => code.replaceAll('mysql://user:pass@localhost:3306/myapp', withDb(url, 'myapp')),
  },
  mssql: {
    env: 'TENANT_TEST_MSSQL_URL', cwd: anyDir, system: ['master', 'tempdb', 'model', 'msdb'], create: 'myapp',
    async open(url) {
      const { parseSqlServerUrl } = await import(pathToFileURL(path.join(root, 'packages/tenant-sqlserver/dist/index.js')).href);
      const c = await new (need(anyDir, 'mssql').ConnectionPool)(parseSqlServerUrl(url)).connect();
      const q = (s) => c.request().query(s);
      return { list: async () => (await q('SELECT name FROM sys.databases')).recordset.map((r) => r.name), drop: (d) => q(`ALTER DATABASE [${d}] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [${d}]`), create: (d) => q(`CREATE DATABASE [${d}]`), close: () => c.close() };
    },
    adapt: (code, url) => code.replaceAll('mssql://user:pass@localhost:1433/myapp?encrypt=false', withDb(url, 'myapp')),
  },
};
/** Prisma examples share the PostgreSQL server. One schema push, then the tables are emptied before each example. */
SERVERS.prisma = {
  ...SERVERS.pg, cwd: prismaDir, adapt: (code) => code,
  exampleEnv: (url) => ({ DATABASE_URL: withDb(url, 'myapp') }),
  state: `import './db.js'; import { tenant } from './tenant.js';
await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' }); await tenant.addTenant({ name: 'Globex Inc', slug: 'globex' });`,
};

/** Which server does this example need? Building an adapter does not connect, but close() and the rest might. */
function serverFor(pkg, code) {
  if (/prisma/.test(pkg)) return 'prisma';
  if (/tenant-(postgres|mysql|sqlserver)$/.test(pkg)) return { 'tenant-postgres': 'pg', 'tenant-mysql': 'mysql', 'tenant-sqlserver': 'mssql' }[pkg];
  return /27017|from '\.\/|import '\.\/|mongooseStorage/.test(code) ? 'mongo' : 'none';
}
const RUN = "await import(process.argv[2]);\nprocess.exit(0);\n"; // ./db.js keeps its connection open on purpose

function expected(code) {
  const lines = code.split('\n');
  const i = lines.findIndex((l) => l.startsWith('// Output:'));
  if (i < 0) return null;
  const first = lines[i].slice('// Output:'.length).trim();
  return (first ? [first] : lines.slice(i + 1).filter((l) => l.startsWith('//')).map((l) => l.slice(3))).join('\n').trim();
}
const freePort = () =>
  new Promise((resolve) => {
    const s = net.createServer().listen(0, () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });

/** Run one example in a fresh state. `curls` = start it as a server first. */
async function runExample({ where, code, want, curls, pkg }, server, url, admin) {
  const env = server.exampleEnv?.(url) ?? {};
  const local = /(from|import) '\.\//.test(code);
  if (admin) {
    for (const d of await admin.list()) if (!server.system.includes(d)) await admin.drop(d);
    if (server.create) await admin.create(server.create);
    if (server === SERVERS.prisma) await pushPrisma(env);
  }
  if (local && server.state && pkg !== 'tenant-storage-prisma') {
    const { err } = await withTempFile(server.cwd, server.state, (f) => withTempFile(server.cwd, RUN, (r) => exec(process.execPath, [r, pathToFileURL(f).href], server.cwd, env)));
    if (err) return problems.push(`${where}: could not prepare the example\n${err}`);
  }
  ran++;
  const adapted = server.adapt ? server.adapt(code, url) : code;
  // Never touch a database the developer runs on a default port: every URL must have been swapped (comments, such as an expected error text, do not count).
  if (/:(27017|5432|3306|1433)\b/.test(adapted.replace(/^\s*\/\/.*$/gm, ''))) return problems.push(`${where}: a database URL was not swapped for the test server`);
  if (!curls) {
    return withTempFile(server.cwd, adapted, async (f) => {
      const { out, err } = local
        ? await withTempFile(server.cwd, RUN, (r) => exec(process.execPath, [r, pathToFileURL(f).href], server.cwd, env))
        : await exec(process.execPath, [f], server.cwd, env);
      if (out !== want || err) problems.push(`${where}\n  expected ${want}\n  got      ${out}\n${err}`);
    });
  }
  const port = await freePort();
  await withTempFile(server.cwd, adapted.replaceAll('3000', port), async (file) => {
    const child = spawn(process.execPath, [file], { cwd: server.cwd, env: { ...process.env, ...env, PORT: undefined } });
    let log = '';
    child.stderr.on('data', (d) => (log += d));
    try {
      await new Promise((resolve, reject) => {
        child.stdout.on('data', resolve);
        child.on('exit', () => reject(new Error(log)));
        setTimeout(() => reject(new Error('server did not start')), 15_000).unref();
      });
      for (const m of curls.matchAll(/^(curl .*)\n# Output: (.*)$/gm)) {
        const { out } = await exec('bash', ['-c', m[1].replaceAll('3000', port)], server.cwd);
        if (out !== m[2]) problems.push(`${where}: ${m[1]}\n  expected ${m[2]}\n  got      ${out}`);
      }
    } catch (err) {
      problems.push(`${where}: ${err.message}`);
    } finally {
      const gone = new Promise((resolve) => child.once('exit', resolve));
      if (child.exitCode === null && child.kill()) await gone;
    }
  });
}

/** Create the example's tables. The SQL is generated once; running the Prisma CLI for every example is slow. */
let prismaSql;
async function pushPrisma(env) {
  const cli = path.join(path.dirname(createRequire(path.join(prismaDir, 'package.json')).resolve('prisma/package.json')), 'build/index.js');
  if (!prismaSql) {
    await exec(process.execPath, [cli, 'generate'], prismaDir, env);
    const { out, err } = await exec(process.execPath, [cli, 'migrate', 'diff', '--from-empty', '--to-schema-datamodel', 'prisma/schema.prisma', '--script'], prismaDir, env);
    if (err) throw new Error(err);
    prismaSql = out;
  }
  const c = new (need(anyDir, 'pg').Client)(env.DATABASE_URL);
  await c.connect();
  await c.query(prismaSql);
  await c.end();
}

const slugify = (h) => h.trim().toLowerCase().replace(/[`*]/g, '').replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-');
const anchors = (md) => new Set([...md.replace(/```[\s\S]*?```/g, '').matchAll(/^#+ (.*)$/gm)].map((m) => slugify(m[1])));

// Prisma snippets with this tag are run by packages/tenant-prisma/src/__tests__/docs-snippets.sqlite.test.ts.
const testedElsewhere = new Set(
  [...read(path.join(root, 'docs/src/content/snippets.ts')).matchAll(/@snippet js prisma-run \*\/\s*export const \w+ = `([^`]*)`/g)].map((m) => `${m[1]}\n`),
);
const add = (server, job) => (queues[server] ??= []).push(job);

for (const name of names) {
  const dir = path.join(root, 'packages', name);
  const docs = path.join(root, 'docs/src/content/packages', name);
  const files = fs.readdirSync(docs).map((f) => path.join(docs, f));
  for (const file of files) {
    const md = read(file);
    const rel = path.relative(root, file).replaceAll('\\', '/');

    let app = null;
    for (const m of md.matchAll(/(<!-- (serve|curl) -->\n)?```(js|bash)\n([\s\S]*?)```/g)) {
      const [, , mark, lang, code] = m;
      const where = `${rel}:${md.slice(0, m.index).split('\n').length}`;
      if (mark === 'serve') app = code;
      else if (mark === 'curl') add(serverFor(name, app), { where, code: app, curls: code, pkg: name });
      else if (lang === 'js') {
        const want = expected(code);
        const fragment = /^app\./m.test(code) || !/^import /m.test(code) || code.includes('// no-check');
        if (want === null || fragment || testedElsewhere.has(code)) continue;
        add(serverFor(name, code), { where, code, want, pkg: name });
      }
    }

    for (const m of md.replace(/```[\s\S]*?```/g, '').matchAll(/\]\(([^)]+)\)/g)) {
      let href = m[1];
      if (href.startsWith(REPO)) href = new URL(href.slice(REPO.length), pathToFileURL(root + path.sep)).href;
      else if (/^https?:/.test(href)) continue;
      else if (href.startsWith('/docs/')) {
        // A page of the site itself.
        links++;
        if (!fs.existsSync(path.join(root, 'docs/src/app', href.split('#')[0], 'page.tsx'))) problems.push(`${rel}: broken link ${href}`);
        continue;
      }
      const url = new URL(href, pathToFileURL(file));
      const target = fileURLToPath(new URL(url.pathname, 'file://'));
      links++;
      if (!fs.existsSync(target)) problems.push(`${rel}: broken link ${m[1]}`);
      else if (url.hash && !anchors(read(target)).has(decodeURIComponent(url.hash.slice(1)))) problems.push(`${rel}: no heading for ${m[1]}`);
    }
  }

  const api = read(path.join(docs, 'api.md'));
  for (const entry of name === 'tenant-core' ? ['index', 'testing', 'sql'] : ['index']) {
    const mod = await import(pathToFileURL(path.join(dir, `dist/${entry}.js`)).href);
    for (const key of Object.keys(mod)) if (!api.includes(key)) problems.push(`${name}/api.md: export ${key} is not documented`);
  }
}

async function drain(key, jobs) {
  const server = SERVERS[key];
  const url = server.env && process.env[server.env];
  if (server.env && !url) return skipped.push(`${jobs.length} ${key} example(s): set ${server.env}`);
  if (!server.env) {
    // No database: a few at a time.
    return Promise.all(Array.from({ length: 4 }, async () => { while (jobs.length) await runExample(jobs.shift(), server); }));
  }
  const admin = await server.open(url);
  try {
    const existing = (await admin.list()).filter((d) => !server.system.includes(d));
    if (existing.length) throw new Error(`${server.env} already has databases (${existing.join(', ')}). Use an empty throwaway server: this script drops everything on it.`);
    try {
      while (jobs.length) await runExample(jobs.shift(), server, url, admin);
    } finally {
      for (const d of await admin.list()) if (!server.system.includes(d)) await admin.drop(d);
    }
  } finally {
    await admin.close();
  }
}

// Different servers run at the same time. pg and prisma share one server, so they take turns.
// allSettled: if one server is refused, the others still finish and remove their temp files.
const { pg, prisma, ...others } = queues;
const settled = await Promise.allSettled([
  ...Object.entries(others).map(([key, jobs]) => drain(key, jobs)),
  (async () => {
    if (pg) await drain('pg', pg);
    if (prisma) await drain('prisma', prisma);
  })(),
]);
const refused = settled.find((r) => r.status === 'rejected');
if (refused) throw refused.reason;
if (problems.length) console.log(problems.join('\n\n'));
for (const s of skipped) console.log(`SKIPPED (not verified): ${s}`);
console.log(`${ran} examples run, ${links} links checked, ${problems.length} problem(s)`);
process.exitCode = problems.length ? 1 : 0;
