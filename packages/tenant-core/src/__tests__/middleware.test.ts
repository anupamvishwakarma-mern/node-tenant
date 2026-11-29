import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createTenant, type TenantSetup } from '../setup.js';
import { TenantContextManager } from '../context.js';
import { createInMemoryStorage } from './in-memory-storage.js';

/** Plain node:http server using tenant.middleware() — no Express. */
function serve(tenant: TenantSetup, mw = tenant.middleware()) {
  return http.createServer((req, res) => {
    void mw(req, res, (err) => {
      if (err) {
        res.statusCode = 500;
        res.end(String(err));
        return;
      }
      setTimeout(() => {
        // context must survive async work after next()
        const ctx = TenantContextManager.current();
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify({ slug: ctx?.slug ?? null }));
      }, 5);
    });
  });
}

function get(port: number, host: string): Promise<{ status: number; body: any }> {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: '/', headers: { host } }, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => resolve({ status: res.statusCode ?? 0, body: JSON.parse(data) }));
    });
    req.on('error', reject);
    req.end();
  });
}

describe('tenant.middleware() (no arguments)', () => {
  const tenant = createTenant({ strategy: 'tenantId', resolver: 'subdomain', storage: createInMemoryStorage() });
  const optional = createTenant({ resolver: 'subdomain', storage: tenant.storage });
  const servers: http.Server[] = [];
  let port = 0;
  let optionalPort = 0;

  beforeAll(async () => {
    await tenant.addTenant({ name: 'Acme', slug: 'acme' });
    await tenant.addTenant({ name: 'Globex', slug: 'globex' });
    const old = await tenant.addTenant({ name: 'Old', slug: 'old' });
    await tenant.manager.updateTenant(old.id, { status: 'suspended' });

    const listen = (s: http.Server) =>
      new Promise<number>((r) => s.listen(0, '127.0.0.1', () => r((s.address() as AddressInfo).port)));
    const s1 = serve(tenant);
    const s2 = serve(optional, optional.middleware({ required: false }));
    servers.push(s1, s2);
    port = await listen(s1);
    optionalPort = await listen(s2);
  });

  afterAll(async () => {
    await Promise.all(servers.map((s) => new Promise((r) => s.close(r))));
  });

  it('resolves the tenant from the subdomain and keeps the context across async work', async () => {
    expect(await get(port, 'acme.localhost:3000')).toEqual({ status: 200, body: { slug: 'acme' } });
    expect(await get(port, 'globex.localhost')).toEqual({ status: 200, body: { slug: 'globex' } });
  });

  it('isolates concurrent requests', async () => {
    const slugs = Array.from({ length: 20 }, (_, i) => (i % 2 ? 'acme' : 'globex'));
    const got = await Promise.all(slugs.map((s) => get(port, `${s}.localhost`)));
    expect(got.map((g) => g.body.slug)).toEqual(slugs);
  });

  it('401 for an unknown tenant or no subdomain', async () => {
    expect(await get(port, 'nobody.localhost')).toEqual({ status: 401, body: { error: 'Tenant not found' } });
    expect((await get(port, 'localhost')).status).toBe(401);
  });

  it('403 for a suspended tenant', async () => {
    expect(await get(port, 'old.localhost')).toEqual({ status: 403, body: { error: 'Tenant is suspended' } });
  });

  it('required: false lets requests without a tenant through', async () => {
    expect(await get(optionalPort, 'localhost')).toEqual({ status: 200, body: { slug: null } });
    expect(await get(optionalPort, 'acme.localhost')).toEqual({ status: 200, body: { slug: 'acme' } });
  });

  it('calls onTenantResolved plugins and emits tenant.resolved', async () => {
    const t = createTenant({ resolver: 'subdomain', storage: tenant.storage });
    const seen: string[] = [];
    t.manager.use({ name: 'p', onTenantResolved: (ctx) => { seen.push(`plugin:${ctx.slug}`); } });
    t.manager.on('tenant.resolved', (ctx) => { seen.push(`event:${ctx.slug}`); });
    const mw = t.middleware();
    await new Promise<void>((resolve) => {
      const res = { statusCode: 0, setHeader() {}, end() {} };
      void mw({ hostname: 'acme.example.com' }, res, () => resolve());
    });
    await new Promise((r) => setTimeout(r, 5));
    expect(seen).toEqual(['plugin:acme', 'event:acme']);
  });

  it('passes resolver errors to next(err)', async () => {
    const t = createTenant({
      storage: tenant.storage,
      resolver: () => { throw new Error('boom'); },
    });
    const err = await new Promise((resolve) => {
      void t.middleware()({}, { statusCode: 0, setHeader() {}, end() {} }, resolve);
    });
    expect(String(err)).toMatch(/boom/);
  });
});

describe('createTenant() helpers', () => {
  it('getTenant / listTenants / deleteTenant by slug or id', async () => {
    const tenant = createTenant({ storage: createInMemoryStorage() });
    const acme = await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' });
    await tenant.addTenant({ name: 'Globex Inc', slug: 'globex' });

    expect((await tenant.getTenant('acme'))?.id).toBe(acme.id);
    expect((await tenant.getTenant(acme.id))?.slug).toBe('acme');
    expect(await tenant.getTenant('nobody')).toBeNull();
    expect((await tenant.listTenants()).map((t) => t.slug)).toEqual(['acme', 'globex']);

    await tenant.deleteTenant('globex');
    expect((await tenant.listTenants()).map((t) => t.slug)).toEqual(['acme']);
    await expect(tenant.deleteTenant('globex')).rejects.toThrow(/not found/);
  });
});
