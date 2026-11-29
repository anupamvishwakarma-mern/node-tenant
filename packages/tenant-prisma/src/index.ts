import { TenantContextManager, type TenantContext, type TenantStrategy } from '@node-tenant/tenant-core';
import { createTenantIdClient, type TenantIdClientOptions } from './tenant-id.js';

export { createTenantIdClient, CONTROL_LAYER_MODELS, type TenantIdClientOptions } from './tenant-id.js';

export interface TenantPrismaOptions extends TenantIdClientOptions {
  /** Override the strategy per tenant id (hybrid mode). */
  strategyOverrides?: Record<string, TenantStrategy>;
  /**
   * Required for the `schema` and `database` strategies: return a PrismaClient for one tenant.
   * - schema:   `key` is the schema name → e.g. `new PrismaClient({ datasourceUrl: `${url}?schema=${key}` })`
   * - database: `key` is the tenant slug → e.g. `new PrismaClient({ datasourceUrl: `${base}/tenant_${key}` })`
   * Called once per key; the client is cached. `key` is validated (`^[a-z0-9_]+$`, max 63) first.
   */
  getClient?: (key: string, ctx: TenantContext) => unknown;
  /** Schema name = `${schemaPrefix}_${slug}` (schema strategy). Default: the slug. */
  schemaPrefix?: string;
}

const KEY_PATTERN = /^[a-z0-9_]+$/;

function assertSafeKey(key: string, what: string): string {
  if (!KEY_PATTERN.test(key) || key.length > 63) {
    throw new Error(`[tenant-prisma] Unsafe ${what} ${JSON.stringify(key)} (allowed: a-z, 0-9, _; max 63 chars).`);
  }
  return key;
}

const tenantIdClients = new WeakMap<object, unknown>();
const routedClients = new WeakMap<object, Map<string, unknown>>();

/**
 * Returns the Prisma client to use for the CURRENT tenant.
 *
 * - `tenantId`: one shared client that scopes every query (`createTenantIdClient`, cached).
 * - `schema` / `database`: a separate client per tenant from `options.getClient` (cached).
 *   There is no `SET search_path` on a shared pool — each tenant has its own connections.
 *
 * Usage:
 *   const db = useTenantPrisma(prisma);
 *   const users = await db.user.findMany(); // only the current tenant's users
 */
export function useTenantPrisma<T extends object>(prisma: T, options: TenantPrismaOptions = {}): T {
  const ctx = TenantContextManager.currentOrThrow();
  const strategy = options.strategyOverrides?.[ctx.id] ?? ctx.strategy;

  if (strategy === 'tenantId') {
    let client = tenantIdClients.get(prisma);
    if (!client) {
      client = createTenantIdClient(prisma, options);
      tenantIdClients.set(prisma, client);
    }
    return client as T;
  }

  if (strategy !== 'schema' && strategy !== 'database') {
    throw new Error(`[tenant-prisma] Unknown strategy "${String(strategy)}".`);
  }
  if (!options.getClient) {
    throw new Error(
      `[tenant-prisma] The "${strategy}" strategy needs options.getClient(key) that returns a PrismaClient ` +
        'for one tenant. Refusing to return the shared client (every tenant would use the same data).',
    );
  }

  const key =
    strategy === 'schema'
      ? assertSafeKey(options.schemaPrefix ? `${options.schemaPrefix}_${ctx.slug}` : ctx.slug, 'schema name')
      : assertSafeKey(ctx.slug, 'tenant slug');

  let cache = routedClients.get(prisma);
  if (!cache) {
    cache = new Map();
    routedClients.set(prisma, cache);
  }
  const cacheKey = `${strategy}:${key}`;
  let client = cache.get(cacheKey);
  if (!client) {
    client = options.getClient(key, ctx);
    if (!client) throw new Error(`[tenant-prisma] getClient(${JSON.stringify(key)}) returned nothing.`);
    cache.set(cacheKey, client);
  }
  return client as T;
}

export { TenantContextManager };
