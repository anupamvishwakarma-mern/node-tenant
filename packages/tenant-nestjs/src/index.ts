import {
  Injectable,
  NestMiddleware,
  ExecutionContext,
  createParamDecorator,
  DynamicModule,
  Module,
  Inject,
} from '@nestjs/common';
import type { Request, Response, NextFunction } from 'express';
import {
  TenantContextManager,
  TenantManager,
  type TenantResolverFn,
  type TenantContext,
} from '@node-tenant/tenant-core';

export const TENANT_MANAGER = 'TENANT_MANAGER';
export const TENANT_RESOLVER = 'TENANT_RESOLVER';

export interface TenantModuleOptions {
  manager: TenantManager;
  resolver: TenantResolverFn<Request>;
  global?: boolean;
}

@Injectable()
export class TenantMiddlewareService implements NestMiddleware {
  constructor(
    @Inject(TENANT_MANAGER) private readonly manager: TenantManager,
    @Inject(TENANT_RESOLVER) private readonly resolver: TenantResolverFn<Request>,
  ) {}

  async use(req: Request, res: Response, next: NextFunction) {
    const result = await this.resolver(req);
    if (!result) {
      res.status(401).json({ error: 'Tenant not found' });
      return;
    }

    const tenant = await this.manager.getTenant(result.tenantId);
    if (!tenant) {
      res.status(401).json({ error: 'Tenant not found' });
      return;
    }

    if (tenant.status !== 'active') {
      res.status(403).json({ error: `Tenant is ${tenant.status}` });
      return;
    }

    const ctx: TenantContext = {
      id: tenant.id,
      slug: tenant.slug,
      strategy: tenant.strategy,
      organizationId: tenant.organizationId,
      config: tenant.config,
    };

    TenantContextManager.run(ctx, () => next());
  }
}

/**
 * Parameter decorator — injects the current tenant context into a controller method.
 *
 * @CurrentTenant() tenant: TenantContext
 */
export const CurrentTenant = createParamDecorator(
  (_data: unknown, _ctx: ExecutionContext): TenantContext => {
    return TenantContextManager.currentOrThrow();
  },
);

@Module({})
export class TenantModule {
  static forRoot(options: TenantModuleOptions): DynamicModule {
    return {
      module: TenantModule,
      global: options.global ?? false,
      providers: [
        { provide: TENANT_MANAGER, useValue: options.manager },
        { provide: TENANT_RESOLVER, useValue: options.resolver },
        TenantMiddlewareService,
      ],
      exports: [TENANT_MANAGER, TenantMiddlewareService],
    };
  }
}

export type { TenantContext };
export { subdomainResolver, domainResolver, headerResolver, chainResolvers } from '@node-tenant/tenant-core';
