import { describe, it, expect, vi } from 'vitest';
import { TenantContextManager, getTenantDataCleaners } from '@node-tenant/tenant-core';
import { useTenantPrisma } from '../index.js';

const as = <T>(id: string, slug: string, fn: () => T) =>
  TenantContextManager.run({ id, slug, strategy: 'schema', config: {} }, fn);
const clients = () => vi.fn((key: string) => ({ key, $disconnect: vi.fn(async () => {}) }));

describe('schema strategy safety', () => {
  it('refuses shared schema names', () => {
    const getClient = clients();
    for (const slug of ['public', 'pg_catalog', 'information_schema']) {
      expect(() => as('1', slug, () => useTenantPrisma({}, { getClient }))).toThrow(/not a tenant/);
    }
    expect(getClient).not.toHaveBeenCalled();
  });

  it('refuses a slug that another tenant used, unless allowSlugReuse', () => {
    const prisma = {};
    const getClient = clients();
    const first = as('old', 'acme', () => useTenantPrisma(prisma, { getClient }));
    expect(() => as('new', 'acme', () => useTenantPrisma(prisma, { getClient }))).toThrow(/another tenant/);
    const second = as('new', 'acme', () => useTenantPrisma(prisma, { getClient, allowSlugReuse: true }));
    expect(second).not.toBe(first);
  });

  it('keeps at most maxClients and disconnects the least recently used', () => {
    const prisma = {};
    const getClient = clients();
    const use = (slug: string) => as(slug, slug, () => useTenantPrisma(prisma, { getClient, maxClients: 2 })) as any;
    const a = use('a');
    const b = use('b');
    use('a');
    use('c');
    expect(b.$disconnect).toHaveBeenCalled();
    expect(a.$disconnect).not.toHaveBeenCalled();
  });

  it('deleteData fails loudly when no scoped client exists', async () => {
    const run = async () => {
      for (const clean of getTenantDataCleaners()) await clean({ id: 'x', slug: 'x', strategy: 'tenantId' } as never);
    };
    await expect(run()).rejects.toThrow(/no scoped client/);
  });
});
