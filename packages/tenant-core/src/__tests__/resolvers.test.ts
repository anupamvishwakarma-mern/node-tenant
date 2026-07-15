import { describe, it, expect, beforeEach } from 'vitest';
import { subdomainResolver, domainResolver, headerResolver, pathResolver, chainResolvers } from '../resolvers.js';
import { createInMemoryStorage } from './in-memory-storage.js';
import type { StorageAdapter } from '../types.js';

describe('Resolvers', () => {
  let storage: StorageAdapter;

  beforeEach(async () => {
    storage = createInMemoryStorage();
    await storage.createTenant({ name: 'Acme', slug: 'acme', strategy: 'tenantId', status: 'active', config: {} });
    const domain = await storage.createTenant({ name: 'Globex', slug: 'globex', strategy: 'tenantId', status: 'active', config: {} });
    await storage.createDomain({ tenantId: domain.id, domain: 'globex.com', isPrimary: true });
  });

  it('resolves from subdomain', async () => {
    const resolver = subdomainResolver(storage);
    const result = await resolver({ hostname: 'acme.example.com' });
    expect(result).not.toBeNull();
  });

  it('resolves from full domain', async () => {
    const resolver = domainResolver(storage);
    const result = await resolver({ hostname: 'globex.com' });
    expect(result).not.toBeNull();
  });

  it('resolves from header', async () => {
    const resolver = headerResolver(storage);
    const result = await resolver({ headers: { 'x-tenant-id': 'acme' } });
    expect(result).not.toBeNull();
  });

  it('resolves from path', async () => {
    const resolver = pathResolver(storage, 1);
    const result = await resolver({ url: '/acme/dashboard' });
    expect(result).not.toBeNull();
  });

  it('chain resolver returns first match', async () => {
    const chain = chainResolvers(
      subdomainResolver(storage),
      headerResolver(storage),
    );
    const result = await chain({ hostname: 'acme.example.com', headers: {} });
    expect(result).not.toBeNull();
  });

  it('returns null when no resolver matches', async () => {
    const resolver = subdomainResolver(storage);
    const result = await resolver({ hostname: 'unknown.example.com' });
    expect(result).toBeNull();
  });
});
