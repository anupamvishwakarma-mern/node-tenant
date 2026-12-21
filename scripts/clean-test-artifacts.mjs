#!/usr/bin/env node
/**
 * Deletes files that TEST RUNS create. Never deletes test source files.
 *
 *   node ../../scripts/clean-test-artifacts.mjs        (a package's posttest)
 *     → removes test databases (test/*.db, *.db-journal) of the current package.
 *       Generated Prisma clients stay: typecheck and your editor need them.
 *
 *   pnpm clean:test                                     (repo root)
 *     → removes ALL test output in every package and example:
 *       test databases, generated Prisma clients (test/generated*),
 *       docs-harness files and leftover doc-verify files.
 *       Run `pnpm test` (pretest) to create them again.
 *
 * The same paths are in the root .gitignore, so they never reach git.
 */
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const all = process.argv.includes('--all');

/** Files a test run writes into <dir>/test (databases only unless --all). */
function cleanTestDir(pkgDir, removed) {
  const testDir = path.join(pkgDir, 'test');
  if (!fs.existsSync(testDir)) return;
  for (const name of fs.readdirSync(testDir)) {
    const p = path.join(testDir, name);
    const isDb = /\.db(-journal)?$/.test(name);
    const isGenerated = /^generated(-[a-z]+)?$/.test(name) && fs.statSync(p).isDirectory();
    if ((isDb || (all && isGenerated)) && !isTracked(p)) {
      fs.rmSync(p, { recursive: true, force: true });
      removed.push(path.relative(root, p));
    }
  }
  if (!all) return;
  // docs-harness: files the docs-snippet tests generate (the committed harness files stay)
  const harness = path.join(testDir, 'docs-harness');
  for (const name of ['.snippet.mjs', '.runner.mjs', 'ai.js', 'test-llm.js']) {
    const p = path.join(harness, name);
    if (fs.existsSync(p) && !isTracked(p)) {
      fs.rmSync(p, { force: true });
      removed.push(path.relative(root, p));
    }
  }
}

/** Safety net: never delete a file git tracks. If git cannot answer, keep the file. */
let tracked;
function isTracked(p) {
  if (tracked === undefined) {
    try {
      const files = execSync('git ls-files', { cwd: root, encoding: 'utf8' }).split('\n').filter(Boolean);
      tracked = new Set(files.map((f) => path.join(root, f)));
    } catch {
      tracked = null;
    }
  }
  if (tracked === null) return true;
  if (tracked.has(p)) return true;
  const prefix = p + path.sep; // a folder: does it hold any tracked file?
  for (const f of tracked) if (f.startsWith(prefix)) return true;
  return false;
}

const removed = [];
if (all) {
  for (const group of ['packages', 'examples']) {
    const base = path.join(root, group);
    if (!fs.existsSync(base)) continue;
    for (const name of fs.readdirSync(base)) {
      const dir = path.join(base, name);
      if (!fs.statSync(dir).isDirectory()) continue;
      cleanTestDir(dir, removed);
      for (const f of ['.verify-snippet.mjs', '.verify-runner.mjs']) {
        const p = path.join(dir, f);
        if (fs.existsSync(p)) {
          fs.rmSync(p, { force: true });
          removed.push(path.relative(root, p));
        }
      }
    }
  }
} else {
  cleanTestDir(process.cwd(), removed);
}

console.log(removed.length ? `clean-test-artifacts: removed ${removed.join(', ')}` : 'clean-test-artifacts: nothing to remove');
