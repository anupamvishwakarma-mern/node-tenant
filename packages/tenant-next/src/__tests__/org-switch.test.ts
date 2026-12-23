/** Organization-admin switching in Next.js Route Handlers (switchTenantCookie + withSwitchedTenant). */
import { describe, it, expect, beforeEach } from 'vitest';
import { createTenant, tenantCacheKey, type Tenant } from '@node-tenant/tenant-core';
import { createMemoryAdapter } from '@node-tenant/tenant-core/testing';
import { switchTenantCookie, withSwitchedTenant, OrgAccessDeniedError, TENANT_SWITCH_COOKIE } from '../index.js';

const SECRET = 'next-test-secret-that-is-long-enough-1';
let tenant: ReturnType<typeof createTenant>;
let a1: Tenant, a2: Tenant, b1: Tenant;
let admins: Set<string>;

/** A minimal NextRequest stand-in: cookies + headers + our user. */
const request = (userId: string | null, cookie?: string, headers: Record<string, string> = {}) => ({
  userId,
  cookies: { get: (name: string) => (name === TENANT_SWITCH_COOKIE && cookie ? { value: cookie } : undefined) },
  headers: new Headers(headers),
});
type Req = ReturnType<typeof request>;

beforeEach(async () => {
  admins = new Set();
  tenant = createTenant({
    adapter: createMemoryAdapter(),
    orgAccess: { getRole: async (u, o) => (admins.has(`${u}@${o}`) ? 'orgAdmin' : null), secret: SECRET },
  });
  const orgA = await tenant.manager.createOrganization({ name: 'A', slug: 'org_a' });
  const orgB = await tenant.manager.createOrganization({ name: 'B', slug: 'org_b' });
  a1 = await tenant.addTenant({ name: 'A1', slug: 'a1', organizationId: orgA.id });
  a2 = await tenant.addTenant({ name: 'A2', slug: 'a2', organizationId: orgA.id });
  b1 = await tenant.addTenant({ name: 'B1', slug: 'b1', organizationId: orgB.id });
  admins.add(`alice@${orgA.id}`);
});

const route = () =>
  withSwitchedTenant<Req>({ tenant, getUserId: (req) => req.userId }, async () => {
    const notes = await tenant.db('notes').find();
    return Response.json({ tenant: tenant.currentOrThrow().slug, cacheKey: tenantCacheKey('stats'), notes: notes.length });
  });

describe('tenant-next org switching', () => {
  it('switchTenantCookie returns an httpOnly cookie with the signed token', async () => {
    const { cookie, tenant: ctx } = await switchTenantCookie(tenant, { userId: 'alice', tenantId: 'a1' });
    expect(cookie).toMatchObject({ name: 'tenant_switch', httpOnly: true, secure: true, sameSite: 'lax', path: '/' });
    expect(cookie.value).toMatch(/^[\w-]+\.[\w-]+$/);
    expect(ctx.id).toBe(a1.id);
  });

  it('the route runs in the switched tenant only; switching drops tenant 1 (data + cache key)', async () => {
    const s1 = await switchTenantCookie(tenant, { userId: 'alice', tenantId: 'a1' });
    await tenant.runAsTenant('a1', () => tenant.db('notes').insert({ text: 'a1 only' }));
    const r1 = await route()(request('alice', s1.cookie.value));
    expect(await r1.json()).toEqual({ tenant: 'a1', cacheKey: `tenant:${a1.id}:stats`, notes: 1 });

    const s2 = await switchTenantCookie(tenant, { userId: 'alice', tenantId: 'a2', currentToken: s1.cookie.value });
    const r2 = await route()(request('alice', s2.cookie.value, { 'x-tenant-id': a1.id }));
    expect(await r2.json()).toEqual({ tenant: 'a2', cacheKey: `tenant:${a2.id}:stats`, notes: 0 });
  });

  it('cannot reach another organization’s tenant; denies without details', async () => {
    await expect(switchTenantCookie(tenant, { userId: 'alice', tenantId: b1.id })).rejects.toThrow(OrgAccessDeniedError);
    const r = await route()(request('alice', undefined, { 'x-tenant-id': b1.id }));
    expect(r.status).toBe(401);
    const s1 = await switchTenantCookie(tenant, { userId: 'alice', tenantId: 'a1' });
    const asBob = await route()(request('bob', s1.cookie.value));
    expect(asBob.status).toBe(403);
    expect(await asBob.json()).toEqual({ error: 'Tenant access denied' });
  });

  it('detaching the tenant revokes the cookie on the next request', async () => {
    const s = await switchTenantCookie(tenant, { userId: 'alice', tenantId: 'a2' });
    expect((await route()(request('alice', s.cookie.value))).status).toBe(200);
    await tenant.manager.detachTenant(a2.id);
    expect((await route()(request('alice', s.cookie.value))).status).toBe(403);
  });
});
