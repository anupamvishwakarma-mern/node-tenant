import { describe, it, expect, beforeEach } from 'vitest';
import {
  assertValidTenantSlug,
  isValidTenantSlug,
  InvalidTenantSlugError,
  TENANT_SLUG_MAX_LENGTH,
} from '../slug.js';
import { TenantManager } from '../manager.js';
import { createTenant } from '../setup.js';
import { createInMemoryStorage } from './in-memory-storage.js';

const VALID = ['acme', 'acme_corp', 'tenant1', '123', 'a', 'a'.repeat(TENANT_SLUG_MAX_LENGTH)];

const INVALID: Array<[string, unknown]> = [
  ['empty string', ''],
  ['space inside', 'acme corp'],
  ['leading space', ' acme'],
  ['trailing space', 'acme '],
  ['dash', 'acme-corp'],
  ['uppercase', 'Acme'],
  ['dot', 'acme.corp'],
  ['slash', 'acme/corp'],
  ['unicode', 'acmé'],
  ['SQL quote', "acme'"],
  ['SQL injection', "acme'; DROP TABLE tenants; --"],
  ['SQL comment', 'acme--'],
  ['semicolon', 'acme;'],
  ['double quote', 'acme"'],
  ['Mongo operator', '$where'],
  ['null byte', 'acme\u0000'],
  ['newline', 'acme\n'],
  ['too long', 'a'.repeat(TENANT_SLUG_MAX_LENGTH + 1)],
  ['very long', 'a'.repeat(10_000)],
  ['number type', 123],
  ['undefined', undefined],
  ['null', null],
];

describe('tenant slug validation', () => {
  it.each(VALID)('accepts %j', (slug) => {
    expect(isValidTenantSlug(slug)).toBe(true);
    expect(assertValidTenantSlug(slug)).toBe(slug);
  });

  it.each(INVALID)('rejects %s', (_label, slug) => {
    expect(isValidTenantSlug(slug)).toBe(false);
    expect(() => assertValidTenantSlug(slug)).toThrow(InvalidTenantSlugError);
  });
});

describe('TenantManager.createTenant slug checks', () => {
  let manager: TenantManager;
  const base = { name: 'X', strategy: 'tenantId' as const, status: 'active' as const, config: {} };

  beforeEach(() => {
    manager = new TenantManager({ storage: createInMemoryStorage() });
  });

  it.each(INVALID)('rejects %s and stores nothing', async (_label, slug) => {
    await expect(manager.createTenant({ ...base, slug: slug as string })).rejects.toThrow(
      InvalidTenantSlugError,
    );
    expect(await manager.listTenants()).toHaveLength(0);
  });

  it('never calls the database adapter for an invalid slug', async () => {
    let called = false;
    const m = new TenantManager({
      storage: createInMemoryStorage(),
      database: {
        createTenantDatabase: async () => { called = true; },
        deleteTenantDatabase: async () => {},
        switchTenant: async () => null,
        migrateTenant: async () => {},
        migrateAll: async () => {},
        seedTenant: async () => {},
      },
    });
    await expect(
      m.createTenant({ ...base, strategy: 'database', slug: 'x"; DROP DATABASE y; --' }),
    ).rejects.toThrow(InvalidTenantSlugError);
    expect(called).toBe(false);
  });

  it('rejects a duplicate slug', async () => {
    await manager.createTenant({ ...base, slug: 'acme' });
    await expect(manager.createTenant({ ...base, slug: 'acme' })).rejects.toThrow(/already exists/);
  });

  it('rejects an invalid slug on update', async () => {
    const t = await manager.createTenant({ ...base, slug: 'acme' });
    await expect(manager.updateTenant(t.id, { slug: 'bad slug' })).rejects.toThrow(
      InvalidTenantSlugError,
    );
    expect((await manager.getTenant(t.id))?.slug).toBe('acme');
  });
});

describe('slug cases from the spec', () => {
  const tenant = () => createTenant({ storage: createInMemoryStorage() });

  it.each([
    ['acme-corp', 'dash'],
    ['acme corp', 'space'],
    ['acme; DROP DATABASE', 'SQL characters'],
    ['', 'empty'],
    ['a'.repeat(64), '64 characters'],
    ['a'.repeat(65), '65 characters'],
  ])('rejects %j (%s)', async (slug) => {
    const t = tenant();
    await expect(t.addTenant({ name: 'X', slug })).rejects.toThrow(InvalidTenantSlugError);
    expect(await t.listTenants()).toEqual([]);
  });

  it('accepts "acme_corp"', async () => {
    const t = tenant();
    const created = await t.addTenant({ name: 'Acme Corp', slug: 'acme_corp' });
    expect(created.slug).toBe('acme_corp');
  });
});
