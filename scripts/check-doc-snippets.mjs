#!/usr/bin/env node
/**
 * Type-checks every doc code sample against the REAL package exports.
 *
 * Sources:
 *   - ```js / ```ts blocks in README.md + the 5 required package READMEs
 *   - `@snippet js|ts` strings in docs/src/content/snippets.ts
 *   - the README quick start must equal examples/express-mongodb-mongoose/index.js
 *
 * It needs a "consumer app" folder where the packed packages are installed
 * (exactly what a user gets from npm). See process.md → "Verify doc snippets".
 *
 * Usage: node scripts/check-doc-snippets.mjs <consumerAppDir>
 * A block starting with `// no-check` is skipped.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const appDir = process.argv[2];
if (!appDir) {
  console.error('Usage: node scripts/check-doc-snippets.mjs <consumerAppDir>');
  process.exit(2);
}

const MD_FILES = [
  'README.md',
  'packages/tenant-core/README.md',
  'packages/tenant-express/README.md',
  'packages/tenant-mongoose/README.md',
  'packages/tenant-mongodb/README.md',
  'packages/tenant-storage-mongodb/README.md',
];
const SNIPPETS_TS = 'docs/src/content/snippets.ts';
const EXAMPLE_DIR = 'examples/express-mongodb-mongoose';
const EXAMPLE_FILES = ['db.js', 'models.js', 'tenant.js', 'server.js'];

// Free variables a fragment may use without declaring them.
const PRELUDE = {
  db: "import type { Db } from 'mongodb'; declare const db: Db;",
  storage: "import type { StorageAdapter } from '@node-tenant/tenant-core'; declare const storage: StorageAdapter;",
  app: "import type { Express } from 'express'; declare const app: Express;",
  tenancy: "import type { TenantSetup } from '@node-tenant/tenant-core'; declare const tenancy: TenantSetup;",
  Note: "import type { Model } from 'mongoose'; declare const Note: Model<any>;",
  noteSchema: "import type { Schema } from 'mongoose'; declare const noteSchema: Schema;",
};

const read = (f) => fs.readFileSync(path.join(root, f), 'utf8').split('\r\n').join('\n');
const blocks = [];

for (const f of MD_FILES) {
  const md = read(f);
  const re = /```(js|ts|javascript|typescript)\n([\s\S]*?)```/g;
  let m;
  while ((m = re.exec(md))) {
    blocks.push({ src: `${f}:${md.slice(0, m.index).split('\n').length}`, lang: m[1], code: m[2] });
  }
}

const snippetsTs = read(SNIPPETS_TS);
const sre = /@snippet (js|ts)(?: ([\w-]+))? \*\/\s*export const (\w+) = `([^`]*)`/g;
let s;
while ((s = sre.exec(snippetsTs))) {
  // prisma-run snippets are verified by RUNNING them (packages/tenant-prisma docs-snippets test), not here.
  if (s[2] === 'prisma-run' || s[2] === 'adapter-run' || s[2]?.startsWith('ai-')) continue; // ai-*: packages/tenant-ai docs-snippets test
  blocks.push({ src: `${SNIPPETS_TS}#${s[3]}`, lang: s[1], code: s[4] });
}

// Quick start in README must contain each example file byte-for-byte,
// and the docs' generated copy must be fresh.
let problems = 0;
const generated = read('docs/src/content/quickstart.generated.ts');
for (const file of EXAMPLE_FILES) {
  const example = read(`${EXAMPLE_DIR}/${file}`);
  if (!blocks.some((b) => b.src.startsWith('README.md') && b.code === example)) {
    console.log(`MISMATCH: README.md has no code block identical to ${EXAMPLE_DIR}/${file}`);
    problems++;
  }
  if (!generated.includes(JSON.stringify(example))) {
    console.log(`MISMATCH: docs quickstart.generated.ts is stale for ${file} — run: node docs/scripts/sync-quickstart.mjs`);
    problems++;
  }
}

const out = path.join(appDir, 'snippets');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
const index = [];
blocks.forEach((b, i) => {
  if (/^\s*\/\/ no-check/.test(b.code)) return;
  const pre = Object.entries(PRELUDE)
    .filter(
      ([name]) =>
        new RegExp('\\b' + name + '\\b').test(b.code) &&
        !new RegExp('(const|let|var|function|class)\\s+' + name + '\\b').test(b.code) &&
        !new RegExp('^import[^\\n]*\\b' + name + '\\b', 'm').test(b.code),
    )
    .map(([, p]) => p);
  const name = `s${String(i + 1).padStart(2, '0')}.${/ts/.test(b.lang) ? 'ts' : 'mts'}`;
  index.push(`${name}  ${b.src}`);
  fs.writeFileSync(path.join(out, name), pre.join('\n') + '\nexport {};\n' + b.code);
});
fs.writeFileSync(path.join(out, 'INDEX.txt'), index.join('\n'));
// The real quick start files sit next to the snippets (and are type-checked themselves),
// so `import { tenant } from './tenant.js'` inside a snippet is fully typed.
for (const file of EXAMPLE_FILES) fs.copyFileSync(path.join(root, EXAMPLE_DIR, file), path.join(out, file));
fs.writeFileSync(
  path.join(appDir, 'tsconfig.snippets.json'),
  JSON.stringify(
    {
      compilerOptions: {
        target: 'ES2022', module: 'NodeNext', moduleResolution: 'NodeNext',
        strict: false, skipLibCheck: true, noEmit: true, types: ['node'],
        allowJs: true, checkJs: true,
      },
      include: ['snippets/*.ts', 'snippets/*.mts', 'snippets/*.js'],
    },
    null,
    2,
  ),
);

try {
  execSync('npx tsc -p tsconfig.snippets.json', { cwd: appDir, stdio: 'pipe' });
  console.log(`${index.length} snippets type-check OK`);
} catch (e) {
  console.log(index.join('\n'));
  console.log('\nTYPE ERRORS:\n' + e.stdout.toString());
  problems++;
}
process.exitCode = problems ? 1 : 0;
