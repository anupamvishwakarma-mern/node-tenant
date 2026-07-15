import type { FastifyPluginAsync, FastifyRequest, FastifyReply } from 'fastify';
import fp from 'fastify-plugin';
import {
  TenantContextManager,
  TenantManager,
  type TenantResolverFn,
  type TenantContext,
} from '@node-tenant/tenant-core';

export interface TenantFastifyOptions {
  manager: TenantManager;
  resolver: TenantResolverFn<FastifyRequest>;
  required?: boolean;
}

const tenantPlugin: FastifyPluginAsync<TenantFastifyOptions> = async (fastify, options) => {
  const { manager, resolver, required = true } = options;

  fastify.addHook('onRequest', async (request: FastifyRequest, reply: FastifyReply) => {
    const result = await resolver(request);

    if (!result) {
      if (required) {
        await reply.status(401).send({ error: 'Tenant not found' });
      }
      return;
    }

    const tenant = await manager.getTenant(result.tenantId);
    if (!tenant) {
      if (required) await reply.status(401).send({ error: 'Tenant not found' });
      return;
    }

    if (tenant.status !== 'active') {
      await reply.status(403).send({ error: `Tenant is ${tenant.status}` });
      return;
    }

    const ctx: TenantContext = {
      id: tenant.id,
      slug: tenant.slug,
      strategy: tenant.strategy,
      organizationId: tenant.organizationId,
      config: tenant.config,
    };

    manager.emit('tenant.resolved', ctx);

    await new Promise<void>((resolve) => {
      TenantContextManager.run(ctx, () => resolve());
    });

    (request as any).tenantContext = ctx;
  });

  fastify.decorateRequest('tenant', null);
};

export const tenantFastifyPlugin = fp(tenantPlugin, {
  fastify: '>=4',
  name: '@node-tenant/tenant-fastify',
});

declare module 'fastify' {
  interface FastifyRequest {
    tenantContext?: TenantContext;
  }
}

export function getCurrentTenant(): TenantContext {
  return TenantContextManager.currentOrThrow();
}

export { subdomainResolver, domainResolver, headerResolver, chainResolvers } from '@node-tenant/tenant-core';
