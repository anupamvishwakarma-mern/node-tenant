#!/usr/bin/env node
// Builds README.md from scripts/README.template.md.
// - {{db.js}} {{models.js}} {{tenant.js}} {{server.js}} → the real quick start files
//   from examples/express-mongodb-mongoose (e2e-tested).
// - {{TRY}} → quickStartTry from docs/src/content/snippets.ts (same text as the docs site).
// - {{snippet:NAME}} → any snippet from docs/src/content/snippets.ts (verified code + output).
// Edit the TEMPLATE, then run: node scripts/build-readme.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8').split('\r\n').join('\n');

let out = read('scripts/README.template.md');
for (const file of ['db.js', 'models.js', 'tenant.js', 'server.js']) {
  out = out.replace(`{{${file}}}`, read(`examples/express-mongodb-mongoose/${file}`).replace(/\n*$/, '\n'));
}
// {{any:tenant.js}} → a file from examples/express-any-database (switching example, tested)
out = out.replace(/\{\{any:([\w.]+)\}\}/g, (_, file) =>
  read(`examples/express-any-database/${file}`).replace(/\n*$/, '\n'),
);
// {{snippet:NAME}} → a verified snippet from docs/src/content/snippets.ts (e.g. an adapter-run one
// that verify-doc-outputs.mjs RUNS), so the README shows exactly the tested code + output.
const snippetsSrc = read('docs/src/content/snippets.ts');
out = out.replace(/\{\{snippet:(\w+)\}\}/g, (_, name) => {
  const found = new RegExp(`export const ${name} = \`([^\`]*)\``).exec(snippetsSrc);
  if (!found) throw new Error(`snippet ${name} not found in snippets.ts`);
  return found[1].replace(/\n*$/, '\n');
});
const m = /export const quickStartTry = `([^`]*)`/.exec(read('docs/src/content/snippets.ts'));
if (!m) throw new Error('quickStartTry not found in snippets.ts');
out = out.replace('{{TRY}}', m[1]);
if (/\{\{[^}]+\}\}/.test(out)) throw new Error('unreplaced placeholder in README template');
fs.writeFileSync(path.join(root, 'README.md'), out);
console.log('wrote README.md');
