import type { NextRequest, NextResponse } from 'next/server.js';
import {
  TenantContextManager,
  TenantManager,
  type TenantResolverFn,
  type TenantContext,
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

export { subdomainResolver, domainResolver, headerResolver, chainResolvers } from '@node-tenant/tenant-core';
