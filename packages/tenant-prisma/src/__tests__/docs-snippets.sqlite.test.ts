/**
 * Runs every `@snippet js prisma-run` example from docs/src/content/snippets.ts
 * (in order, one process each) inside test/docs-harness on the SQLite test client,
 * and checks that what it prints equals its `// Output:` comment.
 * This proves the tenant-prisma part of the docs. The PostgreSQL + tenant-storage-prisma
 * part of the example is pending a test database.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '../../test/generated/index.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const harness = path.resolve(here, '../../test/docs-harness');
const snippetsFile = path.resolve(here, '../../../../docs/src/content/snippets.ts');
const base = new PrismaClient();

const src = fs.readFileSync(snippetsFile, 'utf8').split('\r\n').join('\n');
const snippets = [...src.matchAll(/@snippet js prisma-run \*\/\s*export const (\w+) = `([^`]*)`/g)].map((m) => ({
  name: m[1]!,
  code: m[2]!,
}));

function expectedOutput(code: string): string {
  const lines = code.split('\n');
  const i = lines.findIndex((l) => l.trim().startsWith('// Output:'));
  const first = lines[i]!.trim().slice('// Output:'.length).trim();
  const out = first ? [first] : [];
  for (const l of lines.slice(i + 1)) {
    if (!l.trim().startsWith('//')) break;
    out.push(l.trim().slice(2).trim());
  }
  return out.join('\n');
}

beforeAll(async () => {
  await base.badge.deleteMany();
  await base.comment.deleteMany();
  await base.post.deleteMany();
  await base.user.deleteMany();
});

afterAll(async () => {
  fs.rmSync(path.join(harness, '.snippet.mjs'), { force: true });
  fs.rmSync(path.join(harness, '.runner.mjs'), { force: true });
  await base.badge.deleteMany(); // prismaDeleteBlocked leaves a badge on purpose
  await base.$disconnect();
});

describe('docs: tenant-prisma examples print their documented output', () => {
  it('found the prisma-run snippets', () => {
    expect(snippets.map((s) => s.name)).toEqual(['prismaScoped', 'prismaRefuse', 'prismaById', 'prismaDelete', 'prismaDeleteBlocked']);
  });

  for (const s of snippets) {
    it(s.name, () => {
      fs.writeFileSync(path.join(harness, '.snippet.mjs'), s.code);
      fs.writeFileSync(path.join(harness, '.runner.mjs'), "await import('./.snippet.mjs');\nprocess.exit(0);\n");
      const r = spawnSync(process.execPath, ['.runner.mjs'], { cwd: harness, encoding: 'utf8', timeout: 60_000 });
      expect(r.stderr).toBe('');
      expect(r.status).toBe(0);
      const got = r.stdout.trim().split('\n').map((l) => l.trim()).join('\n');
      expect(got).toBe(expectedOutput(s.code));
    });
  }
});

describe('packages/tenant-prisma/README.md stays in sync', () => {
  const readme = fs.readFileSync(path.resolve(here, '../../README.md'), 'utf8').split('\r\n').join('\n');
  const blocks = [...readme.matchAll(/```js\n([\s\S]*?)```/g)].map((m) => m[1]!);
  const exampleDir = path.resolve(here, '../../../../examples/express-prisma-postgres');
  const read = (f: string) => fs.readFileSync(path.join(exampleDir, f), 'utf8').split('\r\n').join('\n');

  it('every README block with an Output line is a verified prisma-run snippet', () => {
    const withOutput = blocks.filter((b) => b.includes('// Output:'));
    expect(withOutput.length).toBe(snippets.length);
    for (const b of withOutput) expect(snippets.map((s) => s.code + '\n')).toContain(b);
  });

  it.each(['db.js', 'tenant.js'])('README %s block equals the example file', (file) => {
    expect(blocks).toContain(read(file));
  });
});
