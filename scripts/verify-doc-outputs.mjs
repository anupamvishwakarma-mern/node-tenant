#!/usr/bin/env node
/**
 * Runs every `@snippet js run` / `@snippet js run-alone` example from
 * docs/src/content/snippets.ts against a REAL MongoDB and checks that what it
 * prints equals its `// Output:` comment.
 *
 * - `run`       snippets run in file order and share one throwaway database
 *               (common tasks build on each other: create → list → share → delete).
 * - `run-alone` snippets each get their own throwaway database.
 *
 * Snippets run inside examples/express-mongodb-mongoose, so `./db.js`, `./tenant.js`
 * and `./models.js` are the real quick start files. All temp databases are dropped.
 *
 * Usage: TENANT_TEST_MONGO_URI=mongodb://127.0.0.1:27017 node scripts/verify-doc-outputs.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const exampleDir = path.join(root, 'examples/express-mongodb-mongoose');
const BASE = process.env.TENANT_TEST_MONGO_URI;
if (!BASE) {
  console.error('Set TENANT_TEST_MONGO_URI (e.g. mongodb://127.0.0.1:27017)');
  process.exit(2);
}

const src = fs.readFileSync(path.join(root, 'docs/src/content/snippets.ts'), 'utf8').split('\r\n').join('\n');
const re = /@snippet js (run|run-alone) \*\/\s*export const (\w+) = `([^`]*)`/g;
const snippets = [];
let m;
while ((m = re.exec(src))) snippets.push({ mode: m[1], name: m[2], code: m[3] });

/** Collect the expected output from `// Output: x` or `// Output:\n// a\n// b`. */
function expected(code) {
  const lines = code.split('\n');
  const i = lines.findIndex((l) => l.trim().startsWith('// Output:'));
  if (i < 0) return null;
  const first = lines[i].trim().slice('// Output:'.length).trim();
  const out = first ? [first] : [];
  for (const l of lines.slice(i + 1)) {
    if (!l.trim().startsWith('//')) break;
    out.push(l.trim().slice(2).trim());
  }
  return out.join('\n');
}

const stamp = `nt_docverify_${process.pid}`;
const uriFor = (db) => {
  const u = new URL(BASE);
  u.pathname = `/${db}`;
  return u.toString();
};
const tempDbs = new Set();
const snippetFile = path.join(exampleDir, '.verify-snippet.mjs');
const runnerFile = path.join(exampleDir, '.verify-runner.mjs');
fs.writeFileSync(runnerFile, "await import('./.verify-snippet.mjs');\nprocess.exit(0);\n");

// The `run` snippets start where the 5-Minute Quick Start ends:
// tenants acme + globex exist, and Acme has the user Rahul.
const QUICKSTART_STATE = `import './db.js';
import { tenant } from './tenant.js';
import { User } from './models.js';
await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' });
await tenant.addTenant({ name: 'Globex Inc', slug: 'globex' });
await tenant.runAsTenant('acme', async () => { await User.create({ name: 'Rahul', email: 'rahul@acme.com' }); });`;

let failures = 0;
try {
  {
    const db = `${stamp}_shared`;
    tempDbs.add(db);
    fs.writeFileSync(snippetFile, QUICKSTART_STATE);
    const r = spawnSync(process.execPath, [runnerFile], {
      cwd: exampleDir, env: { ...process.env, MONGO_URI: uriFor(db) }, encoding: 'utf8', timeout: 60_000,
    });
    if (r.status !== 0) throw new Error(`quick start state setup failed:\n${r.stderr}`);
    console.log('setup     quick start state (acme, globex, Rahul)');
  }
  for (const s of snippets) {
    const db = s.mode === 'run' ? `${stamp}_shared` : `${stamp}_${s.name}`;
    tempDbs.add(db);
    tempDbs.add(`${db}_control`);
    const code = s.code
      .replaceAll("'mongodb://127.0.0.1:27017'", JSON.stringify(BASE))
      .replaceAll("'tenant_control'", JSON.stringify(`${db}_control`));
    fs.writeFileSync(snippetFile, code);
    const r = spawnSync(process.execPath, [runnerFile], {
      cwd: exampleDir,
      env: { ...process.env, MONGO_URI: uriFor(db) },
      encoding: 'utf8',
      timeout: 60_000,
    });
    const got = (r.stdout ?? '').trim().split('\n').map((l) => l.trim()).join('\n');
    const want = expected(s.code);
    const ok = r.status === 0 && want !== null && got === want;
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${s.mode.padEnd(9)} ${s.name}`);
    if (!ok) {
      failures++;
      console.log(`      expected: ${JSON.stringify(want)}\n      got:      ${JSON.stringify(got)}`);
      if (r.stderr) console.log('      stderr: ' + r.stderr.split('\n').slice(0, 5).join('\n      '));
    }
  }

  // ── adapter-run: Database Support / Switching pages, run in examples/express-any-database ──
  const anyDir = path.join(root, 'examples/express-any-database');
  const SQL_URLS = {
    "'postgres://user:pass@localhost:5432/myapp'": process.env.TENANT_TEST_PG_URL,
    "'mysql://user:pass@localhost:3306/myapp'": process.env.TENANT_TEST_MYSQL_URL,
    "'mssql://user:pass@localhost:1433/myapp?encrypt=false'": process.env.TENANT_TEST_MSSQL_URL,
  };
  const adapterRe = /@snippet js adapter-run \*\/\s*export const (\w+) = `([^`]*)`/g;
  const adapterSnips = [];
  while ((m = adapterRe.exec(src))) adapterSnips.push({ name: m[1], code: m[2] });
  const anySnippet = path.join(anyDir, '.verify-snippet.mjs');
  const anyRunner = path.join(anyDir, '.verify-runner.mjs');
  fs.writeFileSync(anyRunner, "await import('./.verify-snippet.mjs');\nprocess.exit(0);\n");
  tempDbs.add(`${stamp}_adapters`);
  try {
    for (const s of adapterSnips) {
      let code = s.code.replaceAll("'mongodb://localhost:27017/myapp'", JSON.stringify(uriFor(`${stamp}_adapters`)));
      // Snippets that really query a SQL database need its test URL; capability/startup snippets don't connect.
      const needsDb = /tenant\.(db|migrate|ensureTenant|addTenant)\(/.test(s.code);
      let missing = false;
      for (const [literal, url] of Object.entries(SQL_URLS)) {
        if (!code.includes(literal)) continue;
        if (url) code = code.replaceAll(literal, JSON.stringify(url));
        else if (needsDb) missing = true;
      }
      if (missing) {
        failures++;
        console.log(`SKIP  adapter   ${s.name} — set the TENANT_TEST_*_URL it needs (counted as a failure: not verified)`);
        continue;
      }
      fs.writeFileSync(anySnippet, code);
      const r = spawnSync(process.execPath, [anyRunner], { cwd: anyDir, env: process.env, encoding: 'utf8', timeout: 120_000 });
      const got = (r.stdout ?? '').trim().split('\n').map((l) => l.trim()).join('\n');
      const want = expected(s.code);
      const ok = r.status === 0 && want !== null && got === want;
      console.log(`${ok ? 'PASS' : 'FAIL'}  adapter   ${s.name}`);
      if (!ok) {
        failures++;
        console.log(`      expected: ${JSON.stringify(want)}\n      got:      ${JSON.stringify(got)}`);
        if (r.stderr) console.log('      stderr: ' + r.stderr.split('\n').slice(0, 5).join('\n      '));
      }
    }
    snippets.push(...adapterSnips);

    // ── adapter READMEs stay in sync with verified code ──
    // Blocks with "// Output:" must equal a verified snippet; every other js block must at least RUN
    // (constructing an adapter does not connect, so this proves every import and factory exists).
    const verified = new Set([...snippets.map((x) => x.code)]);
    // Root README: every js block with "// Output:" must be a verified snippet ({{snippet:NAME}} in the template).
    {
      const md = fs.readFileSync(path.join(root, 'README.md'), 'utf8').split('\r\n').join('\n');
      const blocks = [...md.matchAll(/```js\n([\s\S]*?)```/g)].map((b) => b[1].replace(/\n$/, ''));
      blocks.forEach((code, i) => {
        if (!code.includes('// Output:')) return;
        const ok = verified.has(code);
        console.log(`${ok ? 'PASS' : 'FAIL'}  readme    README.md block ${i + 1} (identical to a verified snippet)`);
        if (!ok) failures++;
      });
    }
    for (const pkg of ['tenant-mongodb', 'tenant-postgres', 'tenant-mysql', 'tenant-sqlserver']) {
      const md = fs.readFileSync(path.join(root, 'packages', pkg, 'README.md'), 'utf8').split('\r\n').join('\n');
      const blocks = [...md.matchAll(/```js\n([\s\S]*?)```/g)].map((b) => b[1].replace(/\n$/, ''));
      blocks.forEach((code, i) => {
        if (code.includes('// Output:')) {
          const ok = verified.has(code);
          console.log(`${ok ? 'PASS' : 'FAIL'}  readme    ${pkg} block ${i + 1} (identical to a verified snippet)`);
          if (!ok) failures++;
          return;
        }
        if (/MongoClient\(|\.connect\(\)/.test(code)) return; // manual-wiring examples that connect: covered by run-alone snippets
        fs.writeFileSync(anySnippet, code);
        const r = spawnSync(process.execPath, [anyRunner], { cwd: anyDir, env: process.env, encoding: 'utf8', timeout: 60_000 });
        const ok = r.status === 0;
        console.log(`${ok ? 'PASS' : 'FAIL'}  readme    ${pkg} block ${i + 1} (runs)`);
        if (!ok) {
          failures++;
          console.log('      stderr: ' + (r.stderr ?? '').split('\n').slice(0, 5).join('\n      '));
        }
      });
    }
  } finally {
    fs.rmSync(anySnippet, { force: true });
    fs.rmSync(anyRunner, { force: true });
  }
} finally {
  fs.rmSync(snippetFile, { force: true });
  fs.writeFileSync(
    runnerFile,
    "import { MongoClient } from 'mongodb';\n" +
      `const c = await new MongoClient(${JSON.stringify(BASE)}).connect();\n` +
      `for (const d of ${JSON.stringify([...tempDbs])}) await c.db(d).dropDatabase();\n` +
      'await c.close();\n',
  );
  spawnSync(process.execPath, [runnerFile], { cwd: exampleDir, encoding: 'utf8' });
  fs.rmSync(runnerFile, { force: true });
  console.log(`dropped ${tempDbs.size} temp databases`);
}

console.log(failures ? `\n${failures} snippet(s) FAILED` : `\nALL ${snippets.length} runnable snippets print their documented output`);
process.exitCode = failures ? 1 : 0;
