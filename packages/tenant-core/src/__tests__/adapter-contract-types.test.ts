import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertAdapterSupports, isTenantDBAdapter, UnsupportedStrategyError } from '../adapter.js';

const mysqlLike = {
  displayName: 'MySQL',
  capabilities: { tenantId: true, schema: false, database: true, migrations: true },
  unsupportedReason: { schema: 'MySQL schemas are databases' },
} as const;

describe('assertAdapterSupports', () => {
  it('passes for supported strategies', () => {
    expect(() => assertAdapterSupports(mysqlLike, 'tenantId')).not.toThrow();
    expect(() => assertAdapterSupports(mysqlLike, 'database')).not.toThrow();
  });

  it('throws a clear, actionable error for an unsupported strategy', () => {
    expect(() => assertAdapterSupports(mysqlLike, 'schema')).toThrow(UnsupportedStrategyError);
    expect(() => assertAdapterSupports(mysqlLike, 'schema')).toThrow(
      "MySQL does not support the 'schema' strategy (MySQL schemas are databases). " +
        "Use strategy: 'tenantId' or 'database'. See: https://node-tenant.com/docs/database-support",
    );
  });
});

describe('isTenantDBAdapter', () => {
  it('tells an adapter from a plain StorageAdapter', () => {
    expect(isTenantDBAdapter({ capabilities: {}, storage: {}, collection: () => null })).toBe(true);
    expect(isTenantDBAdapter({ createTenant: () => null })).toBe(false);
    expect(isTenantDBAdapter(null)).toBe(false);
  });
});

describe('dependency check: tenant-core has ZERO database-specific imports', () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const DB_MODULES = /^(mongodb|mongoose|pg|pg-.*|mysql|mysql2|mssql|tedious|@prisma\/.*|prisma|typeorm|sequelize|knex|redis|ioredis)(\/.*)?$/;

  it('no source file imports a database driver', () => {
    const srcDir = path.join(root, 'src');
    const files = fs.readdirSync(srcDir).filter((f) => f.endsWith('.ts'));
    const offenders: string[] = [];
    for (const f of files) {
      const code = fs.readFileSync(path.join(srcDir, f), 'utf8');
      for (const m of code.matchAll(/(?:from\s+|import\s*\(\s*)['"]([^'"]+)['"]/g)) {
        if (DB_MODULES.test(m[1]!)) offenders.push(`${f}: ${m[1]}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('package.json declares no database dependency of any kind', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    const all = { ...pkg.dependencies, ...pkg.peerDependencies, ...pkg.optionalDependencies };
    expect(Object.keys(all).filter((d) => DB_MODULES.test(d))).toEqual([]);
  });
});
