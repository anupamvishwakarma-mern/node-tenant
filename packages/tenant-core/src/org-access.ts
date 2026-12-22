/**
 * Organization admins: one person manages many tenants (websites) of ONE company,
 * and switches between them. The library never stores users and never handles login.
 *
 * - Your app tells us the role with `orgAccess.getRole(userId, organizationId)`.
 * - `switchTenant()` checks access and returns a SIGNED switch token (HMAC-SHA256).
 *   Keep it server-side (session) or in an httpOnly cookie. It is never trusted on its own:
 * - EVERY request (`verifySwitch()` / `orgAdminMiddleware()`) checks again:
 *   signature + expiry, same user, the role is still `orgAdmin`, the tenant is still in
 *   that organization, the organization still exists, the tenant is active. Any error = deny.
 * - Every switch and every denied attempt is written to `audit_logs`.
 */
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import type { OrgAdminSession, Tenant, TenantContext } from './types.js';
import type { TenantManager } from './manager.js';
import { runRequestInContext } from './request-context.js';
import type { ConnectMiddleware, MiddlewareResponse, NextFunction } from './middleware.js';

export type OrgRole = 'orgAdmin';

export interface OrgAccessOptions {
  /**
   * Your app answers: is this user an admin of this organization?
   * Return `'orgAdmin'` to allow, anything else (or throw) to deny.
   * Called on every switch AND every request, so make it fast (cache it if you need to).
   */
  getRole(userId: string, organizationId: string): Promise<OrgRole | null> | OrgRole | null;
  /** Secret used to sign switch tokens. At least 32 characters. Keep it out of your code (env var). */
  secret: string;
  /** How long a switch token is valid, in seconds. Default 28 800 (8 hours). */
  ttlSeconds?: number;
  /** getRole() must answer within this many ms, or access is denied. Default 3 000. */
  roleTimeoutMs?: number;
}

/** Why access was denied (also stored in the audit log). */
export type OrgAccessDenyReason =
  | 'not_signed_in'
  | 'no_tenant_selected'
  | 'invalid_switch_token'
  | 'switch_expired'
  | 'user_mismatch'
  | 'tenant_not_found'
  | 'tenant_inactive'
  | 'tenant_not_in_organization'
  | 'organization_not_found'
  | 'not_org_admin'
  | 'role_check_failed'
  | 'check_failed'
  | 'audit_failed';

/** Thrown by switchTenant() when the switch is not allowed. */
export class OrgAccessDeniedError extends Error {
  readonly reason: OrgAccessDenyReason;
  readonly status: 401 | 403;
  constructor(reason: OrgAccessDenyReason) {
    super(`[tenant-core] Tenant switch denied: ${reason}`);
    this.name = 'OrgAccessDeniedError';
    this.reason = reason;
    this.status = reason === 'not_signed_in' ? 401 : 403;
  }
}

export interface SwitchTenantOptions {
  /** The user's current switch token, if any (recorded as "from tenant" in the audit log). */
  currentToken?: string | null;
  /** Client IP for the audit log. */
  ip?: string | null;
}

export interface SwitchTenantResult {
  /** Signed token. Store it server-side or in an httpOnly cookie, never in localStorage. */
  token: string;
  tenant: TenantContext;
  organizationId: string;
  expiresAt: Date;
}

export interface MyTenant {
  id: string;
  slug: string;
  name: string;
  organizationId: string;
}

export type VerifySwitchResult =
  | { ok: true; context: TenantContext; session: OrgAdminSession }
  | { ok: false; status: 401 | 403; reason: OrgAccessDenyReason };

export interface OrgAdminMiddlewareOptions<TRequest = any> {
  /** The signed-in user's id, from YOUR auth (session, JWT, ...). `null` = not signed in. */
  getUserId(req: TRequest): string | null | undefined | Promise<string | null | undefined>;
  /** The switch token you stored after switchTenant() (e.g. `req.session.tenantSwitch`). */
  getSwitchToken(req: TRequest): string | null | undefined | Promise<string | null | undefined>;
  /** Client IP for the audit log. Default: `req.ip` or the socket address. */
  getIp?(req: TRequest): string | null | undefined;
  /** Extra request headers to delete before your handlers run. */
  stripHeaders?: string[];
}

/** Headers a client could forge to pick an organization or tenant. Always deleted by orgAdminMiddleware(). */
export const FORGEABLE_TENANT_HEADERS = [
  'x-tenant-id',
  'x-tenant',
  'x-tenant-slug',
  'x-organization-id',
  'x-org-id',
  'x-tenant-switch',
  'x-switch-tenant',
  'x-switch-token',
] as const;

interface SwitchPayload {
  v: 1;
  sid: string;
  uid: string;
  org: string;
  tid: string;
  iat: number;
  exp: number;
}

const b64 = (buf: Buffer | string) => Buffer.from(buf).toString('base64url');
const AUDIT_ID_MAX = 64;
const auditId = (v: unknown) => (typeof v === 'string' && v ? v.slice(0, AUDIT_ID_MAX) : '-');

export interface OrgAccess {
  listMyTenants(userId: string, organizationId?: string): Promise<MyTenant[]>;
  switchTenant(userId: string, tenantIdOrSlug: string, options?: SwitchTenantOptions): Promise<SwitchTenantResult>;
  verifySwitch(input: { userId: string | null | undefined; token: string | null | undefined; ip?: string | null }): Promise<VerifySwitchResult>;
  orgAdminMiddleware<TRequest = any>(options: OrgAdminMiddlewareOptions<TRequest>): ConnectMiddleware<TRequest>;
}

export function assertOrgAccessOptions(o: OrgAccessOptions): void {
  if (!o || typeof o.getRole !== 'function') {
    throw new Error('[tenant-core] orgAccess.getRole(userId, organizationId) must be a function.');
  }
  if (typeof o.secret !== 'string' || o.secret.length < 32) {
    throw new Error('[tenant-core] orgAccess.secret must be a string of at least 32 characters (use an env var).');
  }
  if (o.ttlSeconds !== undefined && !(Number.isFinite(o.ttlSeconds) && o.ttlSeconds > 0)) {
    throw new Error('[tenant-core] orgAccess.ttlSeconds must be a positive number.');
  }
}

export function createOrgAccess(
  manager: TenantManager,
  options: OrgAccessOptions,
  extra: { tenantHeaderName?: string } = {},
): OrgAccess {
  assertOrgAccessOptions(options);
  const ttl = options.ttlSeconds ?? 8 * 60 * 60;
  const roleTimeoutMs = options.roleTimeoutMs ?? 3_000;
  const sign = (body: string) => createHmac('sha256', options.secret).update(`nt-switch.v1.${body}`).digest();

  const encode = (p: SwitchPayload) => {
    const body = b64(JSON.stringify(p));
    return `${body}.${b64(sign(body))}`;
  };

  /** Signature + shape + expiry. Returns the payload or a deny reason. */
  const decode = (token: unknown): SwitchPayload | 'invalid_switch_token' | 'switch_expired' => {
    if (typeof token !== 'string' || token.length > 4096) return 'invalid_switch_token';
    const parts = token.split('.');
    if (parts.length !== 2 || !parts[0] || !parts[1]) return 'invalid_switch_token';
    const [body, sig] = parts as [string, string];
    const expected = sign(body);
    const given = Buffer.from(sig, 'base64url');
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return 'invalid_switch_token';
    let p: Partial<SwitchPayload>;
    try {
      p = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as Partial<SwitchPayload>;
    } catch {
      return 'invalid_switch_token';
    }
    const strings = [p.sid, p.uid, p.org, p.tid].every((x) => typeof x === 'string' && x.length > 0);
    if (p.v !== 1 || !strings || typeof p.iat !== 'number' || typeof p.exp !== 'number') return 'invalid_switch_token';
    const now = Math.floor(Date.now() / 1000);
    if (p.exp <= now) return 'switch_expired';
    return p as SwitchPayload;
  };

  /** The app's callback, with a timeout. Anything but exactly 'orgAdmin' = no. Errors = deny. */
  const isOrgAdmin = async (userId: string, organizationId: string): Promise<true | 'not_org_admin' | 'role_check_failed'> => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const role = await Promise.race([
        Promise.resolve().then(() => options.getRole(userId, organizationId)),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error('getRole timed out')), roleTimeoutMs);
        }),
      ]);
      return role === 'orgAdmin' ? true : 'not_org_admin';
    } catch {
      return 'role_check_failed';
    } finally {
      if (timer) clearTimeout(timer);
    }
  };

  const toContext = (t: Tenant, session: OrgAdminSession): TenantContext => ({
    id: t.id,
    slug: t.slug,
    strategy: t.strategy,
    organizationId: t.organizationId,
    config: t.config,
    orgAdmin: session,
  });

  /** Live checks shared by switch and per-request verification. */
  const checkTenant = async (
    userId: string,
    tenant: Tenant | null,
    organizationId: string | null,
  ): Promise<OrgAccessDenyReason | null> => {
    if (!tenant) return 'tenant_not_found';
    if (!tenant.organizationId) return 'tenant_not_in_organization';
    if (organizationId !== null && tenant.organizationId !== organizationId) return 'tenant_not_in_organization';
    if (!(await manager.getOrganization(tenant.organizationId))) return 'organization_not_found';
    const role = await isOrgAdmin(userId, tenant.organizationId);
    if (role !== true) return role;
    if (tenant.status !== 'active') return 'tenant_inactive';
    return null;
  };

  const audit = async (entry: {
    allowed: boolean;
    stage: 'switch' | 'request';
    userId: string | null;
    organizationId: string | null;
    fromTenantId: string | null;
    toTenantId: string | null;
    reason?: OrgAccessDenyReason;
    ip?: string | null;
  }) => {
    await manager.storage.createAuditLog({
      tenantId: auditId(entry.toTenantId),
      action: entry.allowed ? 'organization.tenant.switched' : 'organization.access.denied',
      actorId: entry.userId ? auditId(entry.userId) : undefined,
      metadata: {
        organizationId: entry.organizationId,
        fromTenantId: entry.fromTenantId,
        toTenantId: entry.toTenantId,
        outcome: entry.allowed ? 'allowed' : 'denied',
        stage: entry.stage,
        ...(entry.reason ? { reason: entry.reason } : {}),
        ip: entry.ip ?? null,
      },
    });
  };

  const denied = async (
    reason: OrgAccessDenyReason,
    e: { stage: 'switch' | 'request'; userId: string | null; organizationId: string | null; fromTenantId: string | null; toTenantId: string | null; ip?: string | null },
  ) => {
    manager.emit('organization.access.denied', {
      userId: e.userId,
      organizationId: e.organizationId,
      tenantId: e.toTenantId,
      reason,
    });
    try {
      await audit({ allowed: false, reason, ...e });
    } catch (err) {
      // Still denied. Report the audit failure loudly.
      console.error('[tenant-core] Could not write the access-denied audit log:', err);
    }
  };

  const findTenant = async (idOrSlug: string): Promise<Tenant | null> => {
    if (typeof idOrSlug !== 'string' || !idOrSlug) return null;
    return (await manager.getTenant(idOrSlug)) ?? (await manager.getTenantBySlug(idOrSlug));
  };

  const api: OrgAccess = {
    async listMyTenants(userId, organizationId) {
      if (typeof userId !== 'string' || !userId) return [];
      const orgIds = organizationId
        ? [organizationId]
        : (await manager.listOrganizations()).map((o) => o.id);
      const out: MyTenant[] = [];
      for (const orgId of orgIds) {
        if (!(await manager.getOrganization(orgId))) continue;
        if ((await isOrgAdmin(userId, orgId)) !== true) continue;
        const tenants = await manager.getTenantsForOrg(orgId).catch(() => [] as Tenant[]);
        for (const t of tenants) {
          if (t.status === 'active' && t.organizationId === orgId) {
            out.push({ id: t.id, slug: t.slug, name: t.name, organizationId: orgId });
          }
        }
      }
      return out;
    },

    async switchTenant(userId, tenantIdOrSlug, opts = {}) {
      const ip = opts.ip ?? null;
      let fromTenantId: string | null = null;
      let fromCtx: TenantContext | null = null;
      if (opts.currentToken) {
        const cur = decode(opts.currentToken);
        if (typeof cur !== 'string' && cur.uid === userId) {
          fromTenantId = cur.tid;
          const prev = await manager.getTenant(cur.tid);
          if (prev) fromCtx = { id: prev.id, slug: prev.slug, strategy: prev.strategy, organizationId: prev.organizationId, config: prev.config };
        }
      }
      const base = { stage: 'switch' as const, userId: typeof userId === 'string' && userId ? userId : null, fromTenantId, ip };

      if (!base.userId) {
        await denied('not_signed_in', { ...base, organizationId: null, toTenantId: auditId(tenantIdOrSlug) });
        throw new OrgAccessDeniedError('not_signed_in');
      }
      let tenant: Tenant | null = null;
      let reason: OrgAccessDenyReason | null;
      try {
        tenant = await findTenant(tenantIdOrSlug);
        reason = await checkTenant(base.userId, tenant, null);
      } catch {
        reason = 'check_failed';
      }
      if (reason) {
        await denied(reason, { ...base, organizationId: tenant?.organizationId ?? null, toTenantId: tenant?.id ?? auditId(tenantIdOrSlug) });
        throw new OrgAccessDeniedError(reason);
      }
      const t = tenant!;
      const organizationId = t.organizationId!;
      const now = Math.floor(Date.now() / 1000);
      const payload: SwitchPayload = { v: 1, sid: randomUUID(), uid: base.userId, org: organizationId, tid: t.id, iat: now, exp: now + ttl };
      const session: OrgAdminSession = { userId: base.userId, organizationId, sessionId: payload.sid, expiresAt: new Date(payload.exp * 1000) };
      const context = toContext(t, session);

      // No audit record → no switch (fail closed).
      try {
        await audit({ allowed: true, ...base, organizationId, toTenantId: t.id });
      } catch {
        throw new OrgAccessDeniedError('audit_failed');
      }
      await manager.notifySwitched(fromCtx, context);
      manager.emit('organization.tenant.switched', { userId: base.userId, organizationId, fromTenantId, toTenantId: t.id });
      return { token: encode(payload), tenant: context, organizationId, expiresAt: session.expiresAt };
    },

    async verifySwitch({ userId, token, ip }) {
      const uid = typeof userId === 'string' && userId ? userId : null;
      const p = token ? decode(token) : null;
      const e = {
        stage: 'request' as const,
        userId: uid,
        organizationId: p && typeof p !== 'string' ? p.org : null,
        fromTenantId: null,
        toTenantId: p && typeof p !== 'string' ? p.tid : null,
        ip: ip ?? null,
      };
      if (!uid) {
        if (p) await denied('not_signed_in', e);
        return { ok: false, status: 401, reason: 'not_signed_in' };
      }
      if (!token) return { ok: false, status: 401, reason: 'no_tenant_selected' };
      if (typeof p === 'string' || p === null) {
        const reason = p ?? 'invalid_switch_token';
        await denied(reason, e);
        return { ok: false, status: 401, reason };
      }
      if (p.uid !== uid) {
        await denied('user_mismatch', e);
        return { ok: false, status: 403, reason: 'user_mismatch' };
      }
      let reason: OrgAccessDenyReason | null;
      let tenant: Tenant | null = null;
      try {
        tenant = await manager.getTenant(p.tid);
        reason = await checkTenant(uid, tenant, p.org);
      } catch {
        reason = 'check_failed';
      }
      if (reason) {
        await denied(reason, e);
        return { ok: false, status: 403, reason };
      }
      const session: OrgAdminSession = { userId: uid, organizationId: p.org, sessionId: p.sid, expiresAt: new Date(p.exp * 1000) };
      return { ok: true, context: toContext(tenant!, session), session };
    },

    orgAdminMiddleware(mw) {
      const strip = new Set<string>([
        ...FORGEABLE_TENANT_HEADERS,
        ...(extra.tenantHeaderName ? [extra.tenantHeaderName.toLowerCase()] : []),
        ...(mw.stripHeaders ?? []).map((h) => h.toLowerCase()),
      ]);
      return async (req: any, res: MiddlewareResponse, next: NextFunction) => {
        let result: VerifySwitchResult;
        try {
          const userId = await mw.getUserId(req);
          const token = await mw.getSwitchToken(req);
          const ip = mw.getIp ? mw.getIp(req) : (req?.ip ?? req?.socket?.remoteAddress ?? null);
          // Read the token first, then delete every header a client could forge.
          if (req?.headers) for (const h of strip) delete req.headers[h];
          result = await api.verifySwitch({ userId, token, ip });
        } catch (err) {
          return next(err);
        }
        if (!result.ok) {
          res.statusCode = result.status;
          res.setHeader('content-type', 'application/json; charset=utf-8');
          // No reason in the body: it would tell a stranger which tenant ids exist.
          // The reason is in the audit log and the 'organization.access.denied' event.
          res.end(JSON.stringify({ error: result.status === 401 ? 'Sign in and choose a tenant' : 'Tenant access denied' }));
          return;
        }
        // A fresh single-tenant context for this request only.
        runRequestInContext(req, result.context, () => next());
      };
    },
  };
  return api;
}
