/** The old manual adapter must never interpolate an unsafe slug into SQL. */
import { describe, it, expect, vi } from 'vitest';
import { InvalidTenantSlugError, type Tenant } from '@node-tenant/tenant-core';
import { createSQLServerDatabaseAdapter, parseSqlServerUrl } from '../index.js';

const bad = (strategy: Tenant['strategy']): Tenant => ({
  id: '1', name: 'x', slug: "x'); DROP DATABASE master; --", strategy, status: 'active', config: {},
});

describe('createSQLServerDatabaseAdapter (legacy) — slug validation', () => {
  const query = vi.fn(async () => ({ recordset: [] }));
  const request = () => ({ query, input: vi.fn().mockReturnThis(), batch: query });
  const adminPool = { request } as any;
  const adapter = createSQLServerDatabaseAdapter({ adminPool, getTenantPool: () => adminPool } as any);

  it.each(['schema', 'database'] as const)('%s strategy: every method refuses an unsafe slug before any SQL', async (s) => {
    await expect(adapter.createTenantDatabase(bad(s))).rejects.toThrow(InvalidTenantSlugError);
    await expect(adapter.deleteTenantDatabase(bad(s))).rejects.toThrow(InvalidTenantSlugError);
    await expect(adapter.switchTenant(bad(s))).rejects.toThrow(InvalidTenantSlugError);
    await expect(adapter.migrateTenant(bad(s), '.')).rejects.toThrow(InvalidTenantSlugError);
    await expect(adapter.seedTenant(bad(s), async () => {})).rejects.toThrow(InvalidTenantSlugError);
    expect(query).not.toHaveBeenCalled();
  });
});

describe('parseSqlServerUrl', () => {
  it('reads user, password (URL-encoded), host, port, database and TLS flags', () => {
    expect(parseSqlServerUrl('mssql://sa:Pa%21ss@db.local:51433/app?encrypt=false&trustServerCertificate=true')).toEqual({
      user: 'sa', password: 'Pa!ss', server: 'db.local', port: 51433, database: 'app',
      options: { encrypt: false, trustServerCertificate: true },
    });
  });
  it('rejects other schemes', () => {
    expect(() => parseSqlServerUrl('postgres://x@y/z')).toThrow(/mssql:\/\//);
  });
});
