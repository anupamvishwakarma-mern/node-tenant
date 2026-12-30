import { describe, it, expect } from 'vitest';
import { createHttpTenantMiddleware } from '../middleware.js';
import { subdomainResolver } from '../resolvers.js';
import { createTenant } from '../setup.js';
import { createMemoryAdapter } from '../testing.js';

const setup = () => createTenant({ strategy: 'tenantId', resolver: 'header', adapter: createMemoryAdapter() });

describe('onNotFound and baseDomain', () => {
  it('passes a rejecting async onNotFound to next(err)', async () => {
    const { manager } = setup();
    for (const result of [null, { tenantId: 'gone' }]) {
      const mw = createHttpTenantMiddleware(manager, async () => result, {
        onNotFound: async () => {
          throw new Error('lookup failed');
        },
      });
      let seen: unknown;
      await mw({}, {} as never, (err) => {
        seen = err;
      });
      expect((seen as Error).message).toBe('lookup failed');
    }
  });

  it('matches only one label under baseDomain', async () => {
    const tenant = setup();
    await tenant.addTenant({ name: 'Acme', slug: 'acme' });
    const resolve = subdomainResolver(tenant.storage, { baseDomain: 'example.com' });
    expect(await resolve({ hostname: 'ACME.example.com' })).toBeTruthy();
    for (const hostname of ['acme.attacker.example', 'acme.evil-example.com', 'x.acme.example.com', 'example.com']) {
      expect(await resolve({ hostname })).toBeNull();
    }
  });
});
