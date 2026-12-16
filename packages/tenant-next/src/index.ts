import type { NextRequest, NextResponse } from 'next/server.js';
import {
  TenantContextManager,
  TenantManager,
  type TenantResolverFn,
  type TenantContext,
  type TenantSetup,
} from '@node-tenant/tenant-core';

export type NextTenantResolverFn = TenantResolverFn<NextRequest>;

export interface WithTenantOptions {
  manager: TenantManager;
  resolver: NextTenantResolverFn;
  required?: boolean;
}

/**
 * Wrap a Next.js middleware with tenant resolution.
 *
 * Usage in middleware.ts:
 *   export const middleware = withTenant({ manager, resolver }, (req) => NextResponse.next());
 */
export function withTenant(
  options: WithTenantOptions,
  handler: (req: NextRequest, ctx: TenantContext) => NextResponse | Promise<NextResponse>,
) {
  return async (req: NextRequest): Promise<NextResponse> => {
    const { default: NextResponseImpl } = await import('next/server.js');

    const result = await options.resolver(req);
    if (!result) {
      if (options.required !== false) {
        return new (NextResponseImpl.NextResponse)(null, { status: 401 });
      }
      return handler(req, {} as TenantContext);
    }

    const tenant = await options.manager.getTenant(result.tenantId);
    if (!tenant) {
      return new (NextResponseImpl.NextResponse)(null, { status: 401 });
    }

    const ctx: TenantContext = {
      id: tenant.id,
      slug: tenant.slug,
      strategy: tenant.strategy,
      organizationId: tenant.organizationId,
      config: tenant.config,
    };

    return TenantContextManager.run(ctx, () => handler(req, ctx));
  };
}

/**
 * Get the tenant in a Next.js Server Component or Route Handler.
 * Returns the context set by withTenant() or your own server-side resolver.
 */
export async function getTenant(
  manager: TenantManager,
  tenantIdOrSlug: string,
): Promise<TenantContext | null> {
  const tenant =
    (await manager.getTenant(tenantIdOrSlug)) ??
    (await manager.getTenantBySlug(tenantIdOrSlug));
  if (!tenant) return null;
  return {
    id: tenant.id,
    slug: tenant.slug,
    strategy: tenant.strategy,
    organizationId: tenant.organizationId,
    config: tenant.config,
  };
}

export {
  subdomainResolver,
  domainResolver,
  headerResolver,
  chainResolvers,
  tenantCacheKey,
  OrgAccessDeniedError,
} from '@node-tenant/tenant-core';

// ─── Organization admins: switch tenant (Node.js runtime) ─────────────────────

/** The parts of `createTenant({ orgAccess })` these helpers use. */
export interface OrgSwitchTenantSetup {
  switchTenant: TenantSetup['switchTenant'];
  verifySwitch: TenantSetup['verifySwitch'];
}

/** Default cookie that holds the signed switch token. */
export const TENANT_SWITCH_COOKIE = 'tenant_switch';

export interface SwitchCookie {
  name: string;
  value: string;
  httpOnly: true;
  secure: boolean;
  sameSite: 'lax' | 'strict';
  path: string;
  expires: Date;
}

/**
 * Switch an organization admin to ONE tenant and get the cookie to store.
 * All access checks and the audit log happen in tenant-core (switchTenant()).
 * Throws OrgAccessDeniedError when the switch is not allowed.
 *
 * ```ts
 * // app/api/switch/route.ts  (runtime: 'nodejs')
 * const { cookie } = await switchTenantCookie(tenant, { userId, tenantId, currentToken: cookies().get('tenant_switch')?.value });
 * cookies().set(cookie);
 * ```
 */
export async function switchTenantCookie(
  tenant: OrgSwitchTenantSetup,
  input: {
    userId: string;
    tenantId: string;
    currentToken?: string | null;
    ip?: string | null;
    cookieName?: string;
    /** Default true. Set false only for http://localhost. */
    secure?: boolean;
  },
): Promise<{ cookie: SwitchCookie; tenant: TenantContext; organizationId: string }> {
  const result = await tenant.switchTenant(input.userId, input.tenantId, {
    currentToken: input.currentToken ?? null,
    ip: input.ip ?? null,
  });
  return {
    cookie: {
      name: input.cookieName ?? TENANT_SWITCH_COOKIE,
      value: result.token,
      httpOnly: true,
      secure: input.secure ?? true,
      sameSite: 'lax',
      path: '/',
      expires: result.expiresAt,
    },
    tenant: result.tenant,
    organizationId: result.organizationId,
  };
}

export interface WithSwitchedTenantOptions<TReq> {
  tenant: OrgSwitchTenantSetup;
  /** The signed-in user's id from YOUR auth. `null` = not signed in. */
  getUserId(req: TReq): string | null | undefined | Promise<string | null | undefined>;
  /** Default: the `tenant_switch` cookie. */
  getSwitchToken?(req: TReq): string | null | undefined | Promise<string | null | undefined>;
  getIp?(req: TReq): string | null | undefined;
}

type CookieRequest = { cookies?: { get(name: string): { value: string } | undefined }; headers?: Headers };

/**
 * Wrap a Route Handler for organization admins. EVERY request is checked again
 * (signature, same user, still orgAdmin, tenant still in the organization, active).
 * The handler runs in a fresh single-tenant context: `tenant.db()`, `tenantCacheKey()`
 * and any AI layer only see the switched tenant. Denied → 401 / 403 with no details.
 */
export function withSwitchedTenant<TReq extends CookieRequest>(
  options: WithSwitchedTenantOptions<TReq>,
  handler: (req: TReq, ctx: TenantContext) => Response | Promise<Response>,
): (req: TReq) => Promise<Response> {
  return async (req: TReq): Promise<Response> => {
    const userId = await options.getUserId(req);
    const token = options.getSwitchToken
      ? await options.getSwitchToken(req)
      : req.cookies?.get(TENANT_SWITCH_COOKIE)?.value;
    const ip = options.getIp?.(req) ?? req.headers?.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null;
    const result = await options.tenant.verifySwitch({ userId, token, ip });
    if (!result.ok) {
      const error = result.status === 401 ? 'Sign in and choose a tenant' : 'Tenant access denied';
      return new Response(JSON.stringify({ error }), {
        status: result.status,
        headers: { 'content-type': 'application/json; charset=utf-8' },
      });
    }
    return TenantContextManager.run(result.context, () => handler(req, result.context));
  };
}
