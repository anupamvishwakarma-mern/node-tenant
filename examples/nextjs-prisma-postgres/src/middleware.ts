import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { withTenant, subdomainResolver } from '@node-tenant/tenant-next';
import { manager } from './lib/tenant.js';

export const middleware = withTenant(
  {
    manager,
    resolver: subdomainResolver(manager.storage),
    required: false,
  },
  (_req, ctx) => {
    const response = NextResponse.next();
    if (ctx.id) {
      response.headers.set('x-tenant-id', ctx.id);
      response.headers.set('x-tenant-slug', ctx.slug);
    }
    return response;
  },
);

export const config = {
  matcher: ['/((?!_next|favicon.ico).*)'],
};
