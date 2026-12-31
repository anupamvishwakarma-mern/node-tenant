import { describe, it, expect, vi, beforeEach } from 'vitest';
import { TenantContextManager, InvalidTenantSlugError } from '@node-tenant/tenant-core';

const { createConnection } = vi.hoisted(() => ({ createConnection: vi.fn((_uri: string, opts: { dbName: string }) => {
  const models: Record<string, unknown> = {};
  return {
    dbName: opts.dbName,
    models,
    model: vi.fn((name: string, schema?: unknown) => {
      if (!schema) throw new Error('MissingSchemaError');
      models[name] = { modelName: name };
      return models[name];
    }),
  };
}) }));

vi.mock('mongoose', () => ({ default: { createConnection } }));

const { createConnectionPool, useTenantModel, useTenantConnection } = await import('../index.js');

const run = <T>(slug: string, fn: () => T) =>
  TenantContextManager.run({ id: `id-${slug}`, slug, strategy: 'database', config: {} }, fn);

describe('createConnectionPool (database-per-tenant)', () => {
  beforeEach(() => {
    createConnection.mockClear();
  });

  it('opens one database per tenant named tenant_<slug>', () => {
    const pool = createConnectionPool('mongodb://localhost:27017/?authSource=admin');
    const conn = pool('acme') as any;
    expect(createConnection).toHaveBeenCalledWith('mongodb://localhost:27017/?authSource=admin', {
      dbName: 'tenant_acme',
      maxIdleTimeMS: 60_000,
    });
    expect(conn.dbName).toBe('tenant_acme');
  });

  it('caches connections per slug', () => {
    const pool = createConnectionPool('mongodb://x', 'app_');
    expect(pool('acme')).toBe(pool('acme'));
    expect(pool('globex')).not.toBe(pool('acme'));
    expect(createConnection).toHaveBeenCalledTimes(2);
    expect((pool('globex') as any).dbName).toBe('app_globex');
  });

  it.each(['bad slug', 'a-b', '../admin', 'x$y', 'A'])('rejects unsafe slug %j before connecting', (slug) => {
    const pool = createConnectionPool('mongodb://x');
    expect(() => pool(slug)).toThrow(InvalidTenantSlugError);
    expect(createConnection).not.toHaveBeenCalled();
  });

  it('useTenantConnection / useTenantModel use the current tenant', () => {
    const pool = createConnectionPool('mongodb://x');
    const schema = {} as any;
    run('acme', () => {
      expect((useTenantConnection(pool) as any).dbName).toBe('tenant_acme');
      const a = useTenantModel('User', schema, pool);
      const b = useTenantModel('User', schema, pool); // second call reuses the registered model
      expect(a).toBe(b);
    });
  });

  it('useTenantModel throws outside a tenant context', () => {
    const pool = createConnectionPool('mongodb://x');
    expect(() => useTenantModel('User', {} as any, pool)).toThrow(/No tenant context/);
  });
});
