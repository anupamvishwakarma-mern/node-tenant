/**
 * Proves the tenant-ai docs (docs/src/content/snippets.ts):
 * - `@snippet js ai-file`  → written into test/docs-harness (file name = first comment line),
 * - `@snippet js ai-run`   → RUN there in order on a real MongoDB; stdout must equal `// Output:`,
 * - `@snippet js ai-check` → syntax-checked, and every named / default import must exist in its package.
 * The harness files db.js / models.js / tenant.js must stay identical to the quick start.
 * Opt-in like the other Mongo tests: TENANT_TEST_MONGO_URI=mongodb://127.0.0.1:27017
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const here = path.dirname(fileURLToPath(import.meta.url));
const pkgDir = path.resolve(here, '../..');
const repo = path.resolve(pkgDir, '../..');
const harness = path.join(pkgDir, 'test/docs-harness');
const MONGO = process.env['TENANT_TEST_MONGO_URI'];
const dbUri = MONGO ? `${MONGO.replace(/\/+$/, '')}/nt_ai_docs_${Date.now()}` : '';

const src = fs.readFileSync(path.join(repo, 'docs/src/content/snippets.ts'), 'utf8').split('\r\n').join('\n');
const all = [...src.matchAll(/@snippet js (ai-file|ai-run|ai-check) \*\/\s*export const (\w+) = `([^`]*)`/g)].map((m) => ({
  mode: m[1]!,
  name: m[2]!,
  // the TS template literal turns \\n into \n
  code: m[3]!.replace(/\\\\/g, '\\'),
}));
const byMode = (mode: string) => all.filter((s) => s.mode === mode);

function expectedOutput(code: string): string {
  const lines = code.split('\n');
  const i = lines.findIndex((l) => l.trim().startsWith('// Output:'));
  if (i < 0) return '';
  const first = lines[i]!.trim().slice('// Output:'.length).trim();
  const out = first ? [first] : [];
  for (const l of lines.slice(i + 1)) {
    if (!l.trim().startsWith('//')) break;
    out.push(l.trim().slice(2).trim());
  }
  return out.join('\n');
}

function run(file: string, code: string) {
  fs.writeFileSync(path.join(harness, '.snippet.mjs'), code);
  // db.js keeps the connection open: exit once the snippet finished
  fs.writeFileSync(path.join(harness, '.runner.mjs'), `await import('./${file}');\nprocess.exit(0);\n`);
  return spawnSync(process.execPath, ['.runner.mjs'], { cwd: harness, encoding: 'utf8', timeout: 60_000, env: { ...process.env, MONGO_URI: dbUri, NO_COLOR: '1' } });
}

const SEED = `import './db.js';
import { tenant } from './tenant.js';
import { User } from './models.js';
// The state after the 5-Minute Quick Start
await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' });
await tenant.addTenant({ name: 'Globex Inc', slug: 'globex' });
await tenant.runAsTenant('acme', () => User.create({ name: 'Rahul', email: 'rahul@acme.com' }));
`;

describe('docs: tenant-ai snippets', () => {
  it('found the snippets', () => {
    expect(byMode('ai-file').length).toBeGreaterThanOrEqual(2);
    expect(byMode('ai-run').length).toBeGreaterThanOrEqual(10);
    expect(byMode('ai-check').length).toBeGreaterThanOrEqual(5);
    for (const s of byMode('ai-run')) expect(expectedOutput(s.code), s.name).not.toBe('');
  });

  it.each(['db.js', 'models.js', 'tenant.js'])('harness %s equals the quick start file', (file) => {
    const read = (p: string) => fs.readFileSync(p, 'utf8').split('\r\n').join('\n');
    expect(read(path.join(harness, file))).toBe(read(path.join(repo, 'examples/express-mongodb-mongoose', file)));
  });

  describe.skipIf(!MONGO)('ai-run snippets print their documented output (real MongoDB)', () => {
    beforeAll(() => {
      for (const s of byMode('ai-file')) {
        const name = /^\/\/ ([\w.-]+\.js)/.exec(s.code)?.[1];
        if (!name) throw new Error(`${s.name}: first line must be "// file.js — ..."`);
        fs.writeFileSync(path.join(harness, name), s.code + '\n');
      }
      const r = run('.snippet.mjs', SEED);
      if (r.status !== 0) throw new Error(`seed failed: ${r.stderr}`);
    });
    afterAll(() => {
      run('.snippet.mjs', "import mongoose from 'mongoose';\nimport './db.js';\nawait mongoose.connection.dropDatabase();\n");
      for (const f of ['.snippet.mjs', '.runner.mjs']) fs.rmSync(path.join(harness, f), { force: true });
    });

    for (const s of byMode('ai-run')) {
      it(s.name, () => {
        const r = run('.snippet.mjs', s.code);
        expect(r.stderr).toBe('');
        expect(r.status).toBe(0);
        const got = r.stdout.trim().split('\n').map((l) => l.trim()).join('\n');
        expect(got).toBe(expectedOutput(s.code));
      });
    }
  });

  describe('ai-check snippets: valid syntax, every import exists', () => {
    // tenant-ai is ONE package: its subpaths and every provider SDK (dev dependencies) resolve from here.
    const homeOf = (_pkg: string) => pkgDir;
    const exportsCache = new Map<string, string[]>();
    const exportsOf = (pkg: string) => {
      const key = `${homeOf(pkg)}|${pkg}`;
      if (!exportsCache.has(key)) {
        const r = spawnSync(process.execPath, ['--input-type=module', '-e', `const m = await import(${JSON.stringify(pkg)}); console.log(JSON.stringify(Object.keys(m)));`], {
          cwd: homeOf(pkg),
          encoding: 'utf8',
        });
        if (r.status !== 0) throw new Error(`can't import ${pkg} from ${homeOf(pkg)}: ${r.stderr}`);
        exportsCache.set(key, JSON.parse(r.stdout.trim().split('\n').pop()!) as string[]);
      }
      return exportsCache.get(key)!;
    };

    for (const s of byMode('ai-check')) {
      it(s.name, () => {
        const file = path.join(harness, `.check-${s.name}.mjs`);
        fs.writeFileSync(file, s.code);
        const syntax = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
        fs.rmSync(file, { force: true });
        expect(syntax.stderr).toBe('');
        for (const m of s.code.matchAll(/^import\s+(?:(\w+)\s*,?\s*)?(?:\{([^}]*)\})?\s*from\s+'([^']+)';/gm)) {
          const [, def, named, pkg] = m;
          if (pkg!.startsWith('.') || pkg!.startsWith('node:')) continue;
          const keys = exportsOf(pkg!);
          if (def) expect(keys, `${pkg} default`).toContain('default');
          for (const n of (named ?? '').split(',').map((x) => x.trim().split(/\s+as\s+/)[0]!).filter(Boolean)) {
            expect(keys, `${pkg} exports ${n}`).toContain(n);
          }
        }
      });
    }
  });
});

describe('packages/tenant-ai/README.md stays in sync', () => {
  const readme = fs.readFileSync(path.join(pkgDir, 'README.md'), 'utf8').split('\r\n').join('\n');
  const blocks = [...readme.matchAll(/```js\n([\s\S]*?)```/g)].map((m) => m[1]!);

  it('every README js block is a docs snippet, so the README is verified with the docs', () => {
    expect(blocks.length).toBeGreaterThanOrEqual(5);
    const codes = all.map((s) => s.code + '\n');
    for (const b of blocks) expect(codes, b.split('\n')[0]).toContain(b);
  });
});
