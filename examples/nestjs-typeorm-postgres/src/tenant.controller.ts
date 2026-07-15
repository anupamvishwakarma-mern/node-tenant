import { Controller, Get, Post, Body, Inject } from '@nestjs/common';
import { TenantManager } from '@node-tenant/tenant-core';
import { CurrentTenant, TENANT_MANAGER } from '@node-tenant/tenant-nestjs';
import type { TenantContext } from '@node-tenant/tenant-core';

@Controller('tenant')
export class TenantController {
  constructor(@Inject(TENANT_MANAGER) private readonly manager: TenantManager) {}

  @Get('me')
  getCurrentTenant(@CurrentTenant() tenant: TenantContext) {
    return { tenant };
  }

  @Get('list')
  async listTenants() {
    return this.manager.listTenants();
  }

  @Post()
  async createTenant(
    @Body() body: { name: string; slug: string; strategy?: 'tenantId' | 'schema' | 'database' },
  ) {
    return this.manager.createTenant({
      name: body.name,
      slug: body.slug,
      strategy: body.strategy ?? 'tenantId',
      status: 'active',
      config: {},
    });
  }
}
