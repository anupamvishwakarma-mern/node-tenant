/** The old manual adapter must never interpolate an unsafe slug into SQL. */
import { describe, it, expect, vi } from 'vitest';
import { InvalidTenantSlugError, type Tenant } from '@node-tenant/tenant-core';
import { createMySQLDatabaseAdapter, createMysqlAdapter } from '../index.js';

const bad: Tenant = { id: '1', name: 'x', slug: 'x`; DROP DATABASE mysql; --', strategy: 'database', status: 'active', config: {} };

describe('createMySQLDatabaseAdapter (legacy) — slug validation', () => {
  const execute = vi.fn(async () => [[]]);
  const conn = { execute, query: execute, release: vi.fn() };
  const adminPool = { execute, query: execute, getConnection: vi.fn(async () => conn) } as any;
  const adapter = createMySQLDatabaseAdapter({ adminPool });

  it('every method refuses an unsafe slug before any SQL', async () => {
    await expect(adapter.createTenantDatabase(bad)).rejects.toThrow(InvalidTenantSlugError);
    await expect(adapter.deleteTenantDatabase(bad)).rejects.toThrow(InvalidTenantSlugError);
    await expect(adapter.switchTenant(bad)).rejects.toThrow(InvalidTenantSlugError);
    await expect(adapter.migrateTenant(bad, '.')).rejects.toThrow(InvalidTenantSlugError);
    await expect(adapter.seedTenant(bad, async () => {})).rejects.toThrow(InvalidTenantSlugError);
    expect(execute).not.toHaveBeenCalled();
  });
});

describe('createMysqlAdapter — capabilities', () => {
  it("declares no 'schema' support, with the reason", async () => {
    const a = createMysqlAdapter({ connection: 'mysql://u:p@127.0.0.1:1/x' });
    expect(a.capabilities).toEqual({ tenantId: true, schema: false, database: true, migrations: true });
    expect(a.unsupportedReason?.schema).toBe('MySQL schemas are databases');
    await a.close();
  });
});
