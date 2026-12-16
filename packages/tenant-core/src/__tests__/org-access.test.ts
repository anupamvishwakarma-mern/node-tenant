/**
 * Organization admin + tenant switching (createTenant({ orgAccess })).
 * Security rules: fail closed, re-check on every request, audit every switch and denial.
 */
import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { createHmac } from 'node:crypto';
import { createTenant } from '../setup.js';
import { createMemoryAdapter } from '../testing.js';
import { OrgAccessDeniedError, type OrgRole } from '../org-access.js';
import { tenantCacheKey } from '../cache-key.js';
import { TenantContextManager } from '../context.js';
import type { Organization, Tenant, TenantContext, TenantPlugin } from '../types.js';

const SECRET = 'test-secret-that-is-long-enough-123456';

type Setup = ReturnType<typeof createTenant>;
let tenant: Setup;
let roles: Map<string, OrgRole | null>;
let getRole: (userId: string, orgId: string) => Promise<OrgRole | null>;
let orgA: Organization;
let orgB: Organization;
let a1: Tenant, a2: Tenant, a3Inactive: Tenant, b1: Tenant, loose: Tenant;
let switches: Array<{ from: string | null; to: string }>;

const key = (u: string, o: Organization) => `${u}@${o.id}`;

async function build(extra: Partial<Parameters<typeof createTenant>[0]['orgAccess']> = {}) {
  roles = new Map();
  getRole = async (userId, orgId) => roles.get(`${userId}@${orgId}`) ?? null;
  tenant = createTenant({
    adapter: createMemoryAdapter(),
    orgAccess: { getRole: (u, o) => getRole(u, o), secret: SECRET, ...extra },
  });
  orgA = await tenant.manager.createOrganization({ name: 'Acme Group', slug: 'acme_group' });
  orgB = await tenant.manager.createOrganization({ name: 'Beta Group', slug: 'beta_group' });
  a1 = await tenant.addTenant({ name: 'Acme India', slug: 'acme_india', organizationId: orgA.id });
  a2 = await tenant.addTenant({ name: 'Acme USA', slug: 'acme_usa', organizationId: orgA.id });
  a3Inactive = await tenant.addTenant({ name: 'Acme Old', slug: 'acme_old', organizationId: orgA.id, status: 'inactive' });
  b1 = await tenant.addTenant({ name: 'Beta Shop', slug: 'beta_shop', organizationId: orgB.id });
  loose = await tenant.addTenant({ name: 'Solo', slug: 'solo' });
  roles.set(key('alice', orgA), 'orgAdmin');
  roles.set(key('bob', orgB), 'orgAdmin');
  switches = [];
  const plugin: TenantPlugin = {
    name: 'switch-spy',
    onTenantSwitch: (from, to) => { switches.push({ from: from?.id ?? null, to: to.id }); },
  };
  tenant.manager.use(plugin);
}

const audits = async (tenantId: string) => tenant.storage.listAuditLogs(tenantId, 1000);
const denyReason = async (p: Promise<unknown>) => {
  const err = await p.catch((e: unknown) => e);
  expect(err).toBeInstanceOf(OrgAccessDeniedError);
  return (err as OrgAccessDeniedError).reason;
};

/** A fake Express request/response pair for orgAdminMiddleware(). */
function call(
  mw: ReturnType<Setup['orgAdminMiddleware']>,
  req: Record<string, any>,
): Promise<{ status: number; body: any; ctx: TenantContext | undefined; headers: Record<string, unknown> }> {
  return new Promise((resolve, reject) => {
    const res = {
      statusCode: 200,
      setHeader() {},
      end(body?: string) {
        resolve({ status: res.statusCode, body: body ? JSON.parse(body) : undefined, ctx: undefined, headers: req['headers'] });
      },
    };
    void mw(req, res, (err?: unknown) => {
      if (err) return reject(err);
      resolve({ status: 200, body: undefined, ctx: TenantContextManager.current(), headers: req['headers'] });
    });
  });
}

const middleware = () =>
  tenant.orgAdminMiddleware({
    getUserId: (req: any) => req.user?.id ?? null,
    getSwitchToken: (req: any) => req.session?.tenantSwitch ?? null,
  });

beforeEach(async () => {
  await build();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('setup', () => {
  it('checks orgAccess at startup', () => {
    expect(() => createTenant({ adapter: createMemoryAdapter(), orgAccess: { getRole: async () => null, secret: 'short' } })).toThrow(/at least 32/);
    expect(() => createTenant({ adapter: createMemoryAdapter(), orgAccess: { secret: SECRET } as never })).toThrow(/getRole/);
  });

  it('switching methods explain what is missing without orgAccess', async () => {
    const plain = createTenant({ adapter: createMemoryAdapter() });
    expect(() => plain.switchTenant('alice', 'x')).toThrow(/needs `orgAccess`/);
    expect(() => plain.orgAdminMiddleware({ getUserId: () => null, getSwitchToken: () => null })).toThrow(/needs `orgAccess`/);
  });
});

describe('listMyTenants', () => {
  it('lists only active tenants of organizations where the user is orgAdmin', async () => {
    expect((await tenant.listMyTenants('alice')).map((t) => t.slug).sort()).toEqual(['acme_india', 'acme_usa']);
    expect((await tenant.listMyTenants('alice', orgA.id)).map((t) => t.slug).sort()).toEqual(['acme_india', 'acme_usa']);
    expect(await tenant.listMyTenants('alice', orgB.id)).toEqual([]);
    expect((await tenant.listMyTenants('bob')).map((t) => t.slug)).toEqual(['beta_shop']);
    expect(await tenant.listMyTenants('carol')).toEqual([]);
    expect(await tenant.listMyTenants('')).toEqual([]);
  });

  it('skips an organization whose role check throws (fail closed)', async () => {
    getRole = async () => { throw new Error('auth service down'); };
    expect(await tenant.listMyTenants('alice')).toEqual([]);
  });
});

describe('switchTenant', () => {
  it('orgAdmin of org A switches between A’s tenants (by id or slug)', async () => {
    const s1 = await tenant.switchTenant('alice', a1.id, { ip: '10.0.0.1' });
    expect(s1.tenant).toMatchObject({ id: a1.id, slug: 'acme_india', organizationId: orgA.id });
    expect(s1.tenant.orgAdmin).toMatchObject({ userId: 'alice', organizationId: orgA.id });
    expect(s1.expiresAt.getTime()).toBeGreaterThan(Date.now());
    const s2 = await tenant.switchTenant('alice', 'acme_usa', { currentToken: s1.token });
    expect(s2.tenant.id).toBe(a2.id);
    expect(s2.tenant.orgAdmin!.sessionId).not.toBe(s1.tenant.orgAdmin!.sessionId);
    expect(s2.token).not.toBe(s1.token);
  });

  it('cannot reach org B’s tenants: by id, by slug, or a tenant with no organization', async () => {
    expect(await denyReason(tenant.switchTenant('alice', b1.id))).toBe('not_org_admin');
    expect(await denyReason(tenant.switchTenant('alice', 'beta_shop'))).toBe('not_org_admin');
    expect(await denyReason(tenant.switchTenant('alice', loose.id))).toBe('tenant_not_in_organization');
    expect(await denyReason(tenant.switchTenant('alice', 'no_such_tenant'))).toBe('tenant_not_found');
    expect(await denyReason(tenant.switchTenant('carol', a1.id))).toBe('not_org_admin');
    expect(await denyReason(tenant.switchTenant('', a1.id))).toBe('not_signed_in');
  });

  it('denies an inactive tenant', async () => {
    expect(await denyReason(tenant.switchTenant('alice', a3Inactive.id))).toBe('tenant_inactive');
  });

  it('callback error, timeout or any other role = deny', async () => {
    getRole = async () => { throw new Error('boom'); };
    expect(await denyReason(tenant.switchTenant('alice', a1.id))).toBe('role_check_failed');

    await build({ roleTimeoutMs: 30 });
    getRole = () => new Promise(() => {}); // never answers
    expect(await denyReason(tenant.switchTenant('alice', a1.id))).toBe('role_check_failed');

    await build();
    getRole = async () => 'admin' as unknown as OrgRole;
    expect(await denyReason(tenant.switchTenant('alice', a1.id))).toBe('not_org_admin');
    getRole = async () => 'orgadmin' as unknown as OrgRole;
    expect(await denyReason(tenant.switchTenant('alice', a1.id))).toBe('not_org_admin');
  });

  it('no audit record → no switch', async () => {
    const original = tenant.storage.createAuditLog;
    tenant.storage.createAuditLog = async () => { throw new Error('disk full'); };
    expect(await denyReason(tenant.switchTenant('alice', a1.id))).toBe('audit_failed');
    tenant.storage.createAuditLog = original;
  });

  it('tells plugins about every switch (from → to), so they can drop the old tenant’s state', async () => {
    const s1 = await tenant.switchTenant('alice', a1.id);
    await tenant.switchTenant('alice', a2.id, { currentToken: s1.token });
    expect(switches).toEqual([{ from: null, to: a1.id }, { from: a1.id, to: a2.id }]);
  });
});

describe('every request is checked again (verifySwitch / orgAdminMiddleware)', () => {
  it('runs the request in the switched tenant only, and strips forged headers', async () => {
    const { token } = await tenant.switchTenant('alice', a1.id);
    const r = await call(middleware(), {
      user: { id: 'alice' },
      session: { tenantSwitch: token },
      headers: { 'x-tenant-id': b1.id, 'x-organization-id': orgB.id, 'x-switch-tenant': b1.id, accept: 'json' },
    });
    expect(r.status).toBe(200);
    expect(r.ctx).toMatchObject({ id: a1.id, organizationId: orgA.id, orgAdmin: { userId: 'alice' } });
    expect(r.headers).toEqual({ accept: 'json' });
  });

  it('a forged header alone gives nothing; a token is required', async () => {
    const r = await call(middleware(), { user: { id: 'alice' }, headers: { 'x-tenant-id': a1.id, 'x-organization-id': orgA.id } });
    expect(r.status).toBe(401);
    expect(r.ctx).toBeUndefined();
  });

  it('rejects a tampered token, a token signed with another secret, and garbage', async () => {
    const { token } = await tenant.switchTenant('alice', a1.id);
    const [body, sig] = token.split('.') as [string, string];
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString());
    const forgedBody = Buffer.from(JSON.stringify({ ...payload, tid: b1.id, org: orgB.id })).toString('base64url');
    const otherSecret = createHmac('sha256', 'another-secret-another-secret-123').update(`nt-switch.v1.${forgedBody}`).digest('base64url');
    for (const bad of [`${forgedBody}.${sig}`, `${forgedBody}.${otherSecret}`, 'garbage', `${body}.`, `${body}.${sig}.x`]) {
      const v = await tenant.verifySwitch({ userId: 'alice', token: bad });
      expect(v).toEqual({ ok: false, status: 401, reason: 'invalid_switch_token' });
    }
  });

  it('the token is bound to the user who switched', async () => {
    const { token } = await tenant.switchTenant('alice', a1.id);
    expect(await tenant.verifySwitch({ userId: 'bob', token })).toMatchObject({ ok: false, status: 403, reason: 'user_mismatch' });
    expect(await tenant.verifySwitch({ userId: null, token })).toMatchObject({ ok: false, status: 401, reason: 'not_signed_in' });
    const r = await call(middleware(), { user: { id: 'bob' }, session: { tenantSwitch: token }, headers: {} });
    expect(r.status).toBe(403);
    expect(r.body).toEqual({ error: 'Tenant access denied' }); // no reason leaked to the client
  });

  it('expires after ttlSeconds', async () => {
    await build({ ttlSeconds: 60 });
    vi.useFakeTimers({ now: Date.now(), toFake: ['Date'] });
    const { token } = await tenant.switchTenant('alice', a1.id);
    expect((await tenant.verifySwitch({ userId: 'alice', token })).ok).toBe(true);
    vi.setSystemTime(Date.now() + 61_000);
    expect(await tenant.verifySwitch({ userId: 'alice', token })).toMatchObject({ ok: false, reason: 'switch_expired' });
  });

  it('detaching the tenant revokes access on the next request', async () => {
    const { token } = await tenant.switchTenant('alice', a2.id);
    expect((await tenant.verifySwitch({ userId: 'alice', token })).ok).toBe(true);
    await tenant.manager.detachTenant(a2.id);
    expect(await tenant.verifySwitch({ userId: 'alice', token })).toMatchObject({ ok: false, status: 403, reason: 'tenant_not_in_organization' });
  });

  it('moving the tenant to another organization revokes the old switch', async () => {
    const { token } = await tenant.switchTenant('alice', a2.id);
    await tenant.manager.detachTenant(a2.id);
    await tenant.manager.attachTenant(a2.id, orgB.id);
    roles.set(key('alice', orgB), 'orgAdmin'); // even as admin of B: the token was for org A
    expect(await tenant.verifySwitch({ userId: 'alice', token })).toMatchObject({ ok: false, reason: 'tenant_not_in_organization' });
  });

  it('deleting the organization revokes access on the next request', async () => {
    const { token } = await tenant.switchTenant('alice', a1.id);
    await tenant.manager.deleteOrganization(orgA.id, { detachTenants: true });
    expect(await tenant.verifySwitch({ userId: 'alice', token })).toMatchObject({ ok: false, status: 403 });
  });

  it('a removed role, an inactive tenant or a failing callback denies the next request', async () => {
    const { token } = await tenant.switchTenant('alice', a1.id);
    roles.delete(key('alice', orgA));
    expect(await tenant.verifySwitch({ userId: 'alice', token })).toMatchObject({ ok: false, reason: 'not_org_admin' });
    roles.set(key('alice', orgA), 'orgAdmin');
    await tenant.manager.updateTenant(a1.id, { status: 'suspended' });
    expect(await tenant.verifySwitch({ userId: 'alice', token })).toMatchObject({ ok: false, reason: 'tenant_inactive' });
    await tenant.manager.updateTenant(a1.id, { status: 'active' });
    getRole = async () => { throw new Error('auth service down'); };
    expect(await tenant.verifySwitch({ userId: 'alice', token })).toMatchObject({ ok: false, reason: 'role_check_failed' });
    tenant.storage.getTenant = async () => { throw new Error('db down'); };
    expect(await tenant.verifySwitch({ userId: 'alice', token })).toMatchObject({ ok: false, reason: 'check_failed' });
  });
});

describe('no tenant 1 data after switching to tenant 2', () => {
  it('queries, cache keys and context all follow the current switch', async () => {
    const mw = middleware();
    const asAlice = async (token: string, fn: () => Promise<unknown>) => {
      const r = await call(mw, { user: { id: 'alice' }, session: { tenantSwitch: token }, headers: {} });
      expect(r.status).toBe(200);
      return TenantContextManager.run(r.ctx!, fn);
    };
    const s1 = await tenant.switchTenant('alice', a1.id);
    await asAlice(s1.token, () => tenant.db('notes').insert({ text: 'India only' }));
    const key1 = await asAlice(s1.token, async () => tenantCacheKey('dashboard'));

    const s2 = await tenant.switchTenant('alice', a2.id, { currentToken: s1.token });
    expect(await asAlice(s2.token, () => tenant.db('notes').find())).toEqual([]);
    const key2 = await asAlice(s2.token, async () => tenantCacheKey('dashboard'));
    expect(key1).toBe(`tenant:${a1.id}:dashboard`);
    expect(key2).toBe(`tenant:${a2.id}:dashboard`);
    expect(await asAlice(s2.token, async () => tenant.currentOrThrow().id)).toBe(a2.id);
    // an AI layer reads the context per call → it only ever sees tenant 2 now
    expect(await asAlice(s2.token, async () => tenant.currentOrThrow().orgAdmin?.sessionId)).toBe(s2.tenant.orgAdmin!.sessionId);
    expect(() => tenantCacheKey('x')).toThrow(/No tenant context/);
  });
});

describe('audit_logs', () => {
  it('records every switch and every denied attempt (actor, org, from, to, outcome, ip)', async () => {
    const s1 = await tenant.switchTenant('alice', a1.id, { ip: '10.0.0.1' });
    await tenant.switchTenant('alice', a2.id, { currentToken: s1.token, ip: '10.0.0.2' });
    await tenant.switchTenant('alice', b1.id, { currentToken: s1.token, ip: '10.0.0.3' }).catch(() => {});
    await tenant.verifySwitch({ userId: 'bob', token: s1.token, ip: '10.0.0.4' });

    const toA2 = (await audits(a2.id)).find((l) => l.action === 'organization.tenant.switched');
    expect(toA2).toMatchObject({
      actorId: 'alice',
      metadata: { organizationId: orgA.id, fromTenantId: a1.id, toTenantId: a2.id, outcome: 'allowed', stage: 'switch', ip: '10.0.0.2' },
    });
    const toB1 = (await audits(b1.id)).find((l) => l.action === 'organization.access.denied');
    expect(toB1).toMatchObject({
      actorId: 'alice',
      metadata: { organizationId: orgB.id, fromTenantId: a1.id, toTenantId: b1.id, outcome: 'denied', reason: 'not_org_admin', ip: '10.0.0.3' },
    });
    const bobOnA1 = (await audits(a1.id)).find((l) => l.action === 'organization.access.denied');
    expect(bobOnA1).toMatchObject({ actorId: 'bob', metadata: { reason: 'user_mismatch', stage: 'request', ip: '10.0.0.4' } });
  });

  it('records denials even when auditEnabled is false, and emits events', async () => {
    const t2 = createTenant({ adapter: createMemoryAdapter(), auditEnabled: false, orgAccess: { getRole: async () => null, secret: SECRET } });
    const org = await t2.manager.createOrganization({ name: 'X', slug: 'x' });
    const x1 = await t2.addTenant({ name: 'X1', slug: 'x1', organizationId: org.id });
    const events: string[] = [];
    t2.manager.on('organization.access.denied', (e) => { events.push(`${e.userId}:${e.reason}`); });
    await t2.switchTenant('mallory', x1.id).catch(() => {});
    await new Promise((r) => setTimeout(r, 0));
    expect((await t2.storage.listAuditLogs(x1.id)).map((l) => l.action)).toEqual(['organization.access.denied']);
    expect(events).toEqual(['mallory:not_org_admin']);
  });
});
