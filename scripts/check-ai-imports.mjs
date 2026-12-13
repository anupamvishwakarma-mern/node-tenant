#!/usr/bin/env node
/**
 * Fails if @node-tenant/ai's built entries import something they must not.
 *
 *   node scripts/check-ai-imports.mjs        (after `pnpm --filter @node-tenant/ai build`)
 *
 * For each entry (ESM and CJS) it follows every relative import / require (shared chunks
 * included) and collects the bare package names. Allowed:
 *   - every entry:  @node-tenant/tenant-core and Node built-ins
 *   - ./mcp only:   @modelcontextprotocol/sdk (an OPTIONAL peer dependency)
 * So the core entry and the /openai, /anthropic, /gemini converters import NO provider SDK.
 * It also checks package.json: no provider SDK in dependencies, and the MCP SDK is an optional peer.
 * The source-level twin of this check is packages/tenant-ai/src/__tests__/package-boundaries.test.ts.
 */
import fs from 'node:fs';
import path from 'node:path';
import { builtinModules } from 'node:module';
import { fileURLToPath } from 'node:url';

const pkgDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../packages/tenant-ai');
const dist = path.join(pkgDir, 'dist');
const pkg = JSON.parse(fs.readFileSync(path.join(pkgDir, 'package.json'), 'utf8'));

const BASE = ['@node-tenant/tenant-core'];
const ALLOWED = {
  index: BASE,
  openai: BASE,
  anthropic: BASE,
  gemini: BASE,
  mcp: [...BASE, '@modelcontextprotocol/sdk'],
};
const PROVIDER_SDKS = ['openai', '@anthropic-ai/sdk', '@google/genai', '@google/generative-ai', '@modelcontextprotocol/sdk', 'ai', '@ai-sdk/openai', 'langchain', 'ollama', 'cohere-ai', '@mistralai/mistralai'];

const builtins = new Set(builtinModules.flatMap((m) => [m, `node:${m}`]));
const specRe = /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)["']([^"']+)["']/g;
const pkgName = (spec) => (spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0]);

function bareImports(entryFile) {
  const seen = new Set();
  const bare = new Set();
  const stack = [entryFile];
  while (stack.length) {
    const file = stack.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    const code = fs.readFileSync(file, 'utf8').replace(/\/\/# sourceMappingURL=.*$/m, '');
    for (const m of code.matchAll(specRe)) {
      const spec = m[1];
      if (spec.startsWith('.')) stack.push(path.resolve(path.dirname(file), spec));
      else if (!builtins.has(spec) && !builtins.has(spec.split('/')[0])) bare.add(pkgName(spec));
    }
  }
  return bare;
}

const problems = [];
if (!fs.existsSync(dist)) {
  console.error('dist/ not found — build first: pnpm --filter @node-tenant/ai build');
  process.exit(1);
}
for (const [entry, allowed] of Object.entries(ALLOWED)) {
  for (const ext of ['js', 'cjs']) {
    const file = path.join(dist, `${entry}.${ext}`);
    if (!fs.existsSync(file)) {
      problems.push(`missing dist/${entry}.${ext}`);
      continue;
    }
    const found = [...bareImports(file)].sort();
    for (const name of found) if (!allowed.includes(name)) problems.push(`dist/${entry}.${ext} imports '${name}' (allowed: ${allowed.join(', ')})`);
    console.log(`${`${entry}.${ext}`.padEnd(14)} → ${found.join(', ') || '(no packages)'}`);
  }
  const sub = entry === 'index' ? '.' : `./${entry}`;
  if (!pkg.exports?.[sub]) problems.push(`package.json exports has no '${sub}'`);
}

for (const sdk of PROVIDER_SDKS) {
  if (pkg.dependencies?.[sdk]) problems.push(`package.json: '${sdk}' must not be a dependency`);
  if (sdk !== '@modelcontextprotocol/sdk' && pkg.peerDependencies?.[sdk]) problems.push(`package.json: '${sdk}' must not be a peer dependency`);
}
if (pkg.peerDependenciesMeta?.['@modelcontextprotocol/sdk']?.optional !== true) {
  problems.push("package.json: '@modelcontextprotocol/sdk' must be an OPTIONAL peer dependency");
}

if (problems.length) {
  console.error(`\n✗ @node-tenant/ai import check failed:\n  - ${problems.join('\n  - ')}`);
  process.exit(1);
}
console.log('\n✓ @node-tenant/ai: the core entry and the converters import no provider SDK; only ./mcp uses @modelcontextprotocol/sdk.');
