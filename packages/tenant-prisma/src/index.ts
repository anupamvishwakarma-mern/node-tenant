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
  /** Keep at most this many tenant clients; the least recently used one is disconnected. Default: no limit. */
  maxClients?: number;
  /**
   * A new tenant with the slug of an earlier one is refused, because the schema / database still holds the
   * earlier tenant's rows. Set `true` only if you drop it when you delete a tenant.
   */
  allowSlugReuse?: boolean;
}

const KEY_PATTERN = /^[a-z0-9_]+$/;

function assertSafeKey(key: string, what: string): string {
  if (!KEY_PATTERN.test(key) || key.length > 63) {
    throw new Error(`[tenant-prisma] Unsafe ${what} ${JSON.stringify(key)} (allowed: a-z, 0-9, _; max 63 chars).`);
  }
  return key;
}

const routedClients = new WeakMap<object, Map<string, unknown>>();
/** Which tenant first used each schema / database name in this process. */
const keyOwners = new WeakMap<object, Map<string, string>>();

const disconnect = (client: unknown) => {
  void (client as { $disconnect?: () => Promise<void> }).$disconnect?.()?.catch(() => undefined);
};

/**
 * Disconnect and forget the clients of a tenant (`schema` / `database` strategy), e.g. after deleting it.
 * Without a key, all of them. `key` is what getClient() received.
 */
export function disconnectTenantPrisma(prisma: object, key?: string): void {
  const cache = routedClients.get(prisma);
  for (const [cacheKey, client] of cache ?? []) {
    if (key !== undefined && !cacheKey.endsWith(`:${key}`)) continue;
    cache!.delete(cacheKey);
    disconnect(client);
  }
}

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

  if (strategy === 'tenantId') return createTenantIdClient(prisma, options);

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
  if (strategy === 'schema' && (key === 'public' || key === 'information_schema' || key.startsWith('pg_'))) {
    throw new Error(`[tenant-prisma] "${key}" is a database schema of its own, not a tenant's. Use another slug or set schemaPrefix.`);
  }

  let cache = routedClients.get(prisma);
  if (!cache) {
    cache = new Map();
    routedClients.set(prisma, cache);
  }
  const cacheKey = `${strategy}:${key}`;
  let owners = keyOwners.get(prisma);
  if (!owners) keyOwners.set(prisma, (owners = new Map()));
  const owner = owners.get(cacheKey);
  if (owner !== undefined && owner !== ctx.id) {
    if (!options.allowSlugReuse) {
      throw new Error(
        `[tenant-prisma] The ${strategy} "${key}" was used by another tenant and may still hold its rows. ` +
          'Drop or rename it, then restart (or set allowSlugReuse if you always drop it).',
      );
    }
    disconnectTenantPrisma(prisma, key);
  }
  let client = cache.get(cacheKey);
  if (client) {
    cache.delete(cacheKey); // re-inserted below: the Map's order is the order of last use
  } else {
    client = options.getClient(key, ctx);
    if (!client) throw new Error(`[tenant-prisma] getClient(${JSON.stringify(key)}) returned nothing.`);
  }
  cache.set(cacheKey, client);
  owners.set(cacheKey, ctx.id);
  while (options.maxClients && cache.size > Math.max(1, options.maxClients)) {
    const [oldKey, oldClient] = cache.entries().next().value as [string, unknown];
    cache.delete(oldKey);
    disconnect(oldClient);
  }
  return client as T;
}

export { TenantContextManager };
