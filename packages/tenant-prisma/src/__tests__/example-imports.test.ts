/**
 * examples/express-prisma-postgres: every import must exist (docs verification rule).
 * - db.js and tenant.js are imported for real (a PrismaClient does not connect until the first query).
 * - server.js is not started (it would listen); its named imports are checked against the real exports.
 * Running the example end-to-end needs PostgreSQL — pending a test database URL.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const exampleDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../examples/express-prisma-postgres');
const requireFromExample = createRequire(path.join(exampleDir, 'package.json'));

function namedImports(file: string): Array<{ names: string[]; from: string }> {
  const src = fs.readFileSync(path.join(exampleDir, file), 'utf8');
  return [...src.matchAll(/import\s*\{([^}]+)\}\s*from\s*'([^']+)'/g)].map((m) => ({
    names: m[1]!.split(',').map((n) => n.trim().split(/\s+as\s+/)[0]!).filter(Boolean),
    from: m[2]!,
  }));
}

describe('examples/express-prisma-postgres', () => {
  it.each(['db.js', 'tenant.js', 'server.js'])('%s: every named import exists', async (file) => {
    for (const { names, from } of namedImports(file)) {
      const mod = from.startsWith('.')
        ? await import(pathToFileURL(path.join(exampleDir, from)).href)
        : await import(pathToFileURL(requireFromExample.resolve(from)).href);
      for (const name of names) expect(mod[name], `${file}: ${name} from ${from}`).toBeDefined();
    }
  });

  it('tenant.js builds a working setup (middleware + addTenant)', async () => {
    const { tenant } = await import(pathToFileURL(path.join(exampleDir, 'tenant.js')).href);
    expect(typeof tenant.middleware()).toBe('function');
    expect(typeof tenant.addTenant).toBe('function');
    expect(tenant.strategy).toBe('tenantId');
  });

  it('the schema gives User a tenantId column and keeps the control tables', () => {
    const schema = fs.readFileSync(path.join(exampleDir, 'prisma/schema.prisma'), 'utf8');
    expect(schema).toMatch(/model User \{[^}]*tenantId\s+String/);
    expect(schema).toMatch(/model Tenant \{/);
  });
});
