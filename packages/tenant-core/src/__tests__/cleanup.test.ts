import { describe, it, expect, afterEach } from 'vitest';
import { createTenant } from '../setup.js';
import { registerTenantDataCleaner, getTenantDataCleaners } from '../cleanup.js';
import { TenantContextManager } from '../context.js';
import { createInMemoryStorage } from './in-memory-storage.js';

const unregister: Array<() => void> = [];
const register = (fn: Parameters<typeof registerTenantDataCleaner>[0]) => {
  unregister.push(registerTenantDataCleaner(fn));
};

afterEach(() => {
  while (unregister.length) unregister.pop()!();
});

async function setup() {
  const tenant = createTenant({ storage: createInMemoryStorage() });
  await tenant.addTenant({ name: 'Acme', slug: 'acme' });
  await tenant.addTenant({ name: 'Globex', slug: 'globex' });
  return tenant;
}

describe('deleteTenant({ deleteData })', () => {
  it('default: no cleaner runs, 0 documents deleted', async () => {
    let ran = false;
    register(() => { ran = true; });
    const tenant = await setup();
    expect(await tenant.deleteTenant('globex')).toMatchObject({ deletedDocuments: 0 });
    expect(ran).toBe(false);
    expect(await tenant.getTenant('globex')).toBeNull();
  });

  it('runs every cleaner inside the tenant context and sums the counts', async () => {
    const seen: string[] = [];
    register((t) => { seen.push(`a:${t.slug}:${TenantContextManager.current()?.slug}`); return 2; });
    register(async (t) => { seen.push(`b:${t.slug}:${TenantContextManager.current()?.slug}`); return 3; });
    register(() => { seen.push('c'); }); // returns nothing → counts as 0
    const tenant = await setup();
    const globex = await tenant.getTenant('globex');
    const result = await tenant.deleteTenant('globex', { deleteData: true });
    expect(result).toEqual({ tenantId: globex!.id, deletedDocuments: 5 });
    expect(seen).toEqual(['a:globex:globex', 'b:globex:globex', 'c']);
    expect(TenantContextManager.current()).toBeUndefined();
  });

  it('if a cleaner fails, the tenant record is kept (retry later)', async () => {
    register(() => { throw new Error('db down'); });
    const tenant = await setup();
    await expect(tenant.deleteTenant('globex', { deleteData: true })).rejects.toThrow('db down');
    expect(await tenant.getTenant('globex')).not.toBeNull();
  });

  it('unregister removes a cleaner', () => {
    const fn = () => 1;
    const off = registerTenantDataCleaner(fn);
    expect(getTenantDataCleaners()).toContain(fn);
    off();
    expect(getTenantDataCleaners()).not.toContain(fn);
  });
});
