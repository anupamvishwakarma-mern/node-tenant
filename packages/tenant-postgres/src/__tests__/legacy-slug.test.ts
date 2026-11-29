/** The old manual adapter must never interpolate an unsafe slug into SQL. */
import { describe, it, expect, vi } from 'vitest';
import { InvalidTenantSlugError, type Tenant } from '@node-tenant/tenant-core';
import { createPostgresDatabaseAdapter } from '../index.js';

const bad = (strategy: Tenant['strategy']): Tenant => ({
  id: '1', name: 'x', slug: 'x"; DROP SCHEMA public CASCADE; --', strategy, status: 'active', config: {},
});

describe('createPostgresDatabaseAdapter (legacy) — slug validation', () => {
  const query = vi.fn(async () => ({ rows: [] }));
  const client = { query, release: vi.fn() };
  const adminPool = { query, connect: vi.fn(async () => client) } as any;
  const adapter = createPostgresDatabaseAdapter({ adminPool });

  it.each(['schema', 'database'] as const)('%s strategy: every method refuses an unsafe slug before any SQL', async (s) => {
    await expect(adapter.createTenantDatabase(bad(s))).rejects.toThrow(InvalidTenantSlugError);
    await expect(adapter.deleteTenantDatabase(bad(s))).rejects.toThrow(InvalidTenantSlugError);
    await expect(adapter.switchTenant(bad(s))).rejects.toThrow(InvalidTenantSlugError);
    await expect(adapter.migrateTenant(bad(s), '.')).rejects.toThrow(InvalidTenantSlugError);
    await expect(adapter.seedTenant(bad(s), async () => {})).rejects.toThrow(InvalidTenantSlugError);
    expect(query).not.toHaveBeenCalled();
  });

  it('a valid slug still works', async () => {
    await adapter.createTenantDatabase({ ...bad('schema'), slug: 'acme' });
    expect(query).toHaveBeenCalledWith('CREATE SCHEMA IF NOT EXISTS "acme"');
  });
});
