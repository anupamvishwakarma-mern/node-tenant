import { NextRequest, NextResponse } from 'next/server';
import { manager } from '../../../lib/tenant.js';

export async function GET(req: NextRequest) {
  const tenantId = req.headers.get('x-tenant-id');
  if (!tenantId) {
    return NextResponse.json({ error: 'No tenant' }, { status: 401 });
  }
  const tenant = await manager.getTenant(tenantId);
  return NextResponse.json(tenant);
}

export async function POST(req: NextRequest) {
  const body = await req.json() as { name: string; slug: string };
  const tenant = await manager.createTenant({
    name: body.name,
    slug: body.slug,
    strategy: 'tenantId',
    status: 'active',
    config: {},
  });
  return NextResponse.json(tenant, { status: 201 });
}
