import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import express from 'express';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { randomUUID } from 'node:crypto';
import { createTenant, type StorageAdapter, type Tenant } from '@node-tenant/tenant-core';
import { tenantMiddleware, getCurrentTenant } from '../index.js';

/** Minimal in-memory storage — only what the middleware + resolvers need. */
function memoryStorage(): StorageAdapter {
  const tenants = new Map<string, Tenant>();
  const notUsed = async (): Promise<never> => {
    throw new Error('not used in this test');
  };
  return {
    async createTenant(data) {
      const t: Tenant = { id: randomUUID(), ...data };
      tenants.set(t.id, t);
      return t;
    },
    async getTenant(id) { return tenants.get(id) ?? null; },
    async getTenantBySlug(slug) { return [...tenants.values()].find((t) => t.slug === slug) ?? null; },
    async updateTenant(id, data) {
      const t = { ...tenants.get(id)!, ...data };
      tenants.set(id, t);
      return t;
    },
    async deleteTenant(id) { tenants.delete(id); },
    async listTenants() { return [...tenants.values()]; },
    createOrganization: notUsed,
    getOrganization: notUsed,
    updateOrganization: notUsed,
    deleteOrganization: notUsed,
    listOrganizations: notUsed,
    createDomain: notUsed,
    getDomainByHost: async () => null,
    deleteDomain: notUsed,
    createRelationship: notUsed,
    getRelationships: notUsed,
    deleteRelationship: notUsed,
    createResourceShare: notUsed,
    getResourceShares: notUsed,
    deleteResourceShare: notUsed,
    async createAuditLog(data) { return { id: randomUUID(), createdAt: new Date(), ...data }; },
    listAuditLogs: async () => [],
  };
}

describe('tenantMiddleware (Express)', () => {
  let server: Server;
  let base: string;
  const tenancy = createTenant({ strategy: 'tenantId', resolver: 'header', storage: memoryStorage() });
  let acme: Tenant;

  beforeAll(async () => {
    acme = await tenancy.addTenant({ name: 'Acme', slug: 'acme' });
    await tenancy.addTenant({ name: 'Globex', slug: 'globex' });
    const suspended = await tenancy.addTenant({ name: 'Old', slug: 'old' });
    await tenancy.manager.updateTenant(suspended.id, { status: 'suspended' });

    const app = express();
    // The one-line setup from the quick start:
    app.use('/api', tenantMiddleware(tenancy));
    app.get('/api/me', async (_req, res) => {
      await new Promise((r) => setTimeout(r, 5)); // context must survive async work
      res.json({ slug: getCurrentTenant().slug, id: tenancy.currentOrThrow().id });
    });

    // Optional tenant route
    app.use('/open', tenantMiddleware({ ...tenancy, required: false }));
    app.get('/open/me', (_req, res) => res.json({ slug: tenancy.current()?.slug ?? null }));

    // Custom not-found handler
    app.use(
      '/custom',
      tenantMiddleware({
        manager: tenancy.manager,
        resolver: tenancy.resolver,
        onNotFound: (_req, res) => { res.status(400).json({ error: 'pick a tenant' }); },
      }),
    );
    app.get('/custom/me', (_req, res) => res.json({ ok: true }));

    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => resolve());
    });
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

  const get = (path: string, tenant?: string) =>
    fetch(base + path, { headers: tenant ? { 'x-tenant-id': tenant } : {} });

  it('resolves the tenant from the x-tenant-id header (slug)', async () => {
    const res = await get('/api/me', 'acme');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ slug: 'acme', id: acme.id });
  });

  it('resolves the tenant from the x-tenant-id header (id)', async () => {
    const res = await get('/api/me', acme.id);
    expect(await res.json()).toMatchObject({ slug: 'acme' });
  });

  it('keeps concurrent requests isolated', async () => {
    const results = await Promise.all(
      Array.from({ length: 20 }, (_, i) => (i % 2 ? 'acme' : 'globex')).map(async (slug) => {
        const body = (await (await get('/api/me', slug)).json()) as { slug: string };
        return [slug, body.slug];
      }),
    );
    for (const [sent, got] of results) expect(got).toBe(sent);
  });

  it('returns 401 when the header is missing', async () => {
    const res = await get('/api/me');
    expect(res.status).toBe(401);
  });

  it('returns 401 for an unknown tenant', async () => {
    const res = await get('/api/me', 'nobody');
    expect(res.status).toBe(401);
  });

  it('returns 403 for a suspended tenant', async () => {
    const res = await get('/api/me', 'old');
    expect(res.status).toBe(403);
  });

  it('required: false lets requests without a tenant through', async () => {
    expect(await (await get('/open/me')).json()).toEqual({ slug: null });
    expect(await (await get('/open/me', 'acme')).json()).toEqual({ slug: 'acme' });
  });

  it('calls onNotFound when provided', async () => {
    const res = await get('/custom/me');
    expect(res.status).toBe(400);
  });
});
