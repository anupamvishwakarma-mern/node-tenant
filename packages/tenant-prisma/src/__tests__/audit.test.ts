/**
 * Audit regression tests (AUDIT.md, known issue #3).
 *
 * Gaps 1–9 (tenantId strategy) are covered with a REAL Prisma client in
 * `tenant-id.sqlite.test.ts`. This file covers gaps 10–13 (schema / database
 * strategies), which route each tenant to its own client — tested with fakes
 * because they need PostgreSQL / several databases.
 *
 * All former `it.fails` gap tests are now normal `it` tests: every gap is closed.
 */
import { describe, it, expect, vi } from 'vitest';
import { TenantContextManager, type TenantStrategy } from '@node-tenant/tenant-core';
import { useTenantPrisma } from '../index.js';

const as = <T>(slug: string, strategy: TenantStrategy, fn: () => T) =>
  TenantContextManager.run({ id: `id-${slug}`, slug, strategy, config: {} }, fn);

function fakeClient(name: string) {
  const raw: string[] = [];
  return {
    name,
    raw,
    user: { findMany: vi.fn(async () => name) },
    $executeRawUnsafe: vi.fn(async (sql: string) => { raw.push(sql); return 0; }),
    $queryRawUnsafe: vi.fn(async (sql: string) => { raw.push(sql); return []; }),
  };
}

describe('schema strategy (gaps 10–12)', () => {
  it('gap 10: each tenant gets its OWN client (no SET search_path on a shared pool)', async () => {
    const shared = fakeClient('shared');
    const getClient = vi.fn((key: string) => fakeClient(key));
    const [a, b] = await Promise.all([
      as('acme', 'schema', async () => useTenantPrisma(shared, { getClient }).user.findMany()),
      as('globex', 'schema', async () => useTenantPrisma(shared, { getClient }).user.findMany()),
    ]);
    expect([a, b]).toEqual(['acme', 'globex']);
    expect(shared.$executeRawUnsafe).not.toHaveBeenCalled();
  });

  it('caches one client per schema (getClient called once)', () => {
    const shared = fakeClient('shared');
    const getClient = vi.fn((key: string) => fakeClient(key));
    const c1 = as('acme', 'schema', () => useTenantPrisma(shared, { getClient }));
    const c2 = as('acme', 'schema', () => useTenantPrisma(shared, { getClient }));
    expect(c1).toBe(c2);
    expect(getClient).toHaveBeenCalledTimes(1);
  });

  it('uses schemaPrefix: schema name = prefix_slug', () => {
    const getClient = vi.fn((key: string) => fakeClient(key));
    const c = as('acme', 'schema', () => useTenantPrisma(fakeClient('shared'), { getClient, schemaPrefix: 'app' }));
    expect((c as any).name).toBe('app_acme');
  });

  it('gap 11: an unsafe schemaPrefix is refused before any client is built', () => {
    const getClient = vi.fn((key: string) => fakeClient(key));
    expect(() =>
      as('acme', 'schema', () =>
        useTenantPrisma(fakeClient('shared'), { getClient, schemaPrefix: 'x"; DROP SCHEMA public; --' }),
      ),
    ).toThrow(/Unsafe schema name/);
    expect(getClient).not.toHaveBeenCalled();
  });

  it('gap 11b: an unsafe slug (e.g. stored before slug validation existed) is refused', () => {
    const getClient = vi.fn((key: string) => fakeClient(key));
    expect(() => as('Acme-Corp', 'schema', () => useTenantPrisma(fakeClient('shared'), { getClient }))).toThrow(
      /Unsafe schema name/,
    );
  });

  it('gap 12: raw SQL runs on the tenant’s own client (no search_path needed)', async () => {
    const shared = fakeClient('shared');
    const clients: Record<string, ReturnType<typeof fakeClient>> = {};
    const getClient = (key: string) => (clients[key] = fakeClient(key));
    await as('acme', 'schema', async () => useTenantPrisma(shared, { getClient }).$queryRawUnsafe('SELECT 1'));
    expect(clients['acme']!.raw).toEqual(['SELECT 1']);
    expect(shared.raw).toEqual([]);
  });
});

describe('database strategy (gap 13)', () => {
  it('gap 13: without getClient it throws instead of returning the shared client', () => {
    expect(() => as('acme', 'database', () => useTenantPrisma(fakeClient('shared')))).toThrow(
      /needs options.getClient/,
    );
  });

  it('returns a per-tenant client keyed by slug', () => {
    const getClient = vi.fn((key: string) => fakeClient(key));
    const c = as('acme', 'database', () => useTenantPrisma(fakeClient('shared'), { getClient }));
    expect((c as any).name).toBe('acme');
    expect(getClient).toHaveBeenCalledWith('acme', expect.objectContaining({ slug: 'acme' }));
  });

  it('schema and database clients for the same slug are cached separately', () => {
    const shared = fakeClient('shared');
    const getClient = vi.fn((key: string) => fakeClient(key));
    const s = as('acme', 'schema', () => useTenantPrisma(shared, { getClient }));
    const d = as('acme', 'database', () => useTenantPrisma(shared, { getClient }));
    expect(s).not.toBe(d);
  });
});

describe('general', () => {
  it('outside a tenant context useTenantPrisma throws (fails closed)', () => {
    expect(() => useTenantPrisma(fakeClient('shared'))).toThrow(/No tenant context/);
  });

  it('strategyOverrides route one tenant differently (hybrid)', () => {
    const getClient = vi.fn((key: string) => fakeClient(key));
    const c = as('acme', 'tenantId', () =>
      useTenantPrisma(fakeClient('shared'), { getClient, strategyOverrides: { 'id-acme': 'database' } }),
    );
    expect((c as any).name).toBe('acme');
  });
});
