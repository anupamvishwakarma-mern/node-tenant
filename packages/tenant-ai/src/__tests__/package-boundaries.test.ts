/**
 * Source-level twin of scripts/check-ai-imports.mjs (which checks the built dist/).
 * Follows every relative import from each entry and collects the packages it reaches.
 * The core entry and the /openai, /anthropic, /gemini converters may import only
 * @node-tenant/tenant-core (+ type-only ORM imports) and Node built-ins — never a provider SDK.
 * Only /mcp may import @modelcontextprotocol/sdk.
 */
import fs from 'node:fs';
import { builtinModules } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const src = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const builtins = new Set(builtinModules.flatMap((m) => [m, `node:${m}`]));
const pkgName = (s: string) => (s.startsWith('@') ? s.split('/').slice(0, 2).join('/') : s.split('/')[0]!);

/** Runtime packages reached from `entry` (type-only imports are erased, so they are skipped). */
function reachedPackages(entry: string): { runtime: Set<string>; files: Set<string> } {
  const runtime = new Set<string>();
  const files = new Set<string>();
  const stack = [path.join(src, entry)];
  while (stack.length) {
    const file = stack.pop()!;
    if (files.has(file)) continue;
    files.add(file);
    const code = stripComments(fs.readFileSync(file, 'utf8'));
    for (const m of code.matchAll(/^(import|export)\s+(type\s+)?[^'";]*?from\s+'([^']+)'|^import\s+'([^']+)'/gm)) {
      const typeOnly = Boolean(m[2]);
      const spec = (m[3] ?? m[4])!;
      if (spec.startsWith('.')) {
        if (!typeOnly) stack.push(path.resolve(path.dirname(file), spec.replace(/\.js$/, '.ts')));
      } else if (!typeOnly && !builtins.has(spec) && !builtins.has(spec.split('/')[0]!)) {
        runtime.add(pkgName(spec));
      }
    }
    for (const m of code.matchAll(/\bimport\(\s*'([^']+)'\s*\)/g)) runtime.add(pkgName(m[1]!));
  }
  return { runtime, files };
}

/** Code without comments, so example code in doc comments doesn't count as an import. */
const stripComments = (code: string) => code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

const SDK = /^(openai|@anthropic-ai\/.*|@google\/genai|@google\/generative-ai|@modelcontextprotocol\/.*|ai|@ai-sdk\/.*|langchain|@langchain\/.*|ollama)$/;

describe('package boundaries: no provider SDK outside ./mcp', () => {
  it.each(['index.ts', 'openai/index.ts', 'anthropic/index.ts', 'gemini/index.ts'])('%s reaches no provider SDK', (entry) => {
    const { runtime, files } = reachedPackages(entry);
    expect([...runtime].filter((p) => SDK.test(p))).toEqual([]);
    // Only tenant-core may be reached (the converters use type-only imports, so they reach nothing).
    expect([...runtime].filter((p) => p !== '@node-tenant/tenant-core')).toEqual([]);
    // Converters stay apart from each other and from mcp.
    if (entry !== 'index.ts') {
      const others = ['openai', 'anthropic', 'gemini', 'mcp'].filter((d) => !entry.startsWith(d));
      expect([...files].filter((f) => others.some((d) => f.includes(`${path.sep}${d}${path.sep}`)))).toEqual([]);
    }
  });

  it('the core entry does not reach any subpath file', () => {
    const { files } = reachedPackages('index.ts');
    expect([...files].filter((f) => /[\\/](openai|anthropic|gemini|mcp)[\\/]/.test(f))).toEqual([]);
  });

  it('no file outside src/mcp imports @modelcontextprotocol/sdk, and no source file imports another provider SDK', () => {
    const walk = (dir: string): string[] =>
      fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? (d.name === '__tests__' ? [] : walk(path.join(dir, d.name))) : [path.join(dir, d.name)]));
    for (const file of walk(src).filter((f) => f.endsWith('.ts'))) {
      const code = stripComments(fs.readFileSync(file, 'utf8'));
      const specs = [...code.matchAll(/from\s+'([^']+)'|import\(\s*'([^']+)'\s*\)|require\(\s*'([^']+)'\s*\)|^import\s+'([^']+)'/gm)].map((m) => (m[1] ?? m[2] ?? m[3] ?? m[4])!);
      const sdks = specs.filter((s) => !s.startsWith('.') && SDK.test(pkgName(s)));
      const inMcp = file.includes(`${path.sep}mcp${path.sep}`);
      expect(sdks.filter((s) => !(inMcp && s.startsWith('@modelcontextprotocol/sdk'))), path.relative(src, file)).toEqual([]);
    }
  });

  it('package.json: SDKs are not dependencies; the MCP SDK is an optional peer', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(src, '../package.json'), 'utf8')) as {
      dependencies?: Record<string, string>;
      peerDependencies?: Record<string, string>;
      peerDependenciesMeta?: Record<string, { optional?: boolean }>;
      exports: Record<string, unknown>;
    };
    expect(Object.keys(pkg.dependencies ?? {})).toEqual(['@node-tenant/tenant-core']);
    expect(Object.keys(pkg.peerDependencies ?? {}).filter((p) => SDK.test(p))).toEqual(['@modelcontextprotocol/sdk']);
    expect(pkg.peerDependenciesMeta?.['@modelcontextprotocol/sdk']?.optional).toBe(true);
    expect(Object.keys(pkg.exports)).toEqual(expect.arrayContaining(['.', './openai', './anthropic', './gemini', './mcp']));
  });
});
