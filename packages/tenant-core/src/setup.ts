import type {
  DatabaseAdapter,
  StorageAdapter,
  Tenant,
  TenantContext,
  TenantResolverFn,
  TenantStatus,
  TenantStrategy,
} from './types.js';
import { TenantManager, type DeleteTenantOptions, type DeleteTenantResult } from './manager.js';
import { TenantContextManager } from './context.js';
import {
  domainResolver,
  headerResolver,
  pathResolver,
  subdomainResolver,
  type HttpLikeRequest,
} from './resolvers.js';
import {
  createHttpTenantMiddleware,
  type ConnectMiddleware,
  type TenantHttpMiddlewareOptions,
} from './middleware.js';

/** Built-in resolver shortcuts accepted by `createTenant({ resolver })`. */
export type BuiltInResolverName = 'header' | 'subdomain' | 'domain' | 'path';

export interface CreateTenantOptions<TRequest = HttpLikeRequest> {
  /** Where tenant records live (e.g. `createMongoStorage(db)`). Required. */
  storage: StorageAdapter;
  /**
   * Default isolation strategy for tenants created with `addTenant()`.
   * Default: `'tenantId'` (one shared database, every row has a tenantId).
   */
  strategy?: TenantStrategy;
  /**
   * How to find the tenant for a request.
   * A shortcut (`'header'`, `'subdomain'`, `'domain'`, `'path'`) or your own resolver function.
   * Default: `'header'` (reads the `x-tenant-id` header).
   */
  resolver?: BuiltInResolverName | TenantResolverFn<TRequest>;
  /** Header name used by the `'header'` shortcut. Default: `'x-tenant-id'`. */
  headerName?: string;
  /** URL segment used by the `'path'` shortcut (1 = first segment). Default: `1`. */
  pathPosition?: number;
  /** Optional database adapter (needed only for the `'database'` strategy). */
  database?: DatabaseAdapter;
  /** Write audit logs for lifecycle actions. Default: `true`. */
  auditEnabled?: boolean;
}

export interface AddTenantInput {
  name: string;
  slug: string;
  strategy?: TenantStrategy;
  status?: TenantStatus;
  config?: Record<string, unknown>;
  organizationId?: string;
  metadata?: Record<string, unknown>;
}

/** Everything wired together. Pass it straight to a framework middleware. */
export interface TenantSetup<TRequest = HttpLikeRequest> {
  manager: TenantManager;
  storage: StorageAdapter;
  strategy: TenantStrategy;
  resolver: TenantResolverFn<TRequest>;
  /** Create a tenant using the default strategy, `status: 'active'` and `config: {}`. */
  addTenant(input: AddTenantInput): Promise<Tenant>;
  /** Like `addTenant`, but returns the existing tenant if the slug is already taken. */
  ensureTenant(input: AddTenantInput): Promise<Tenant>;
  /** Current tenant (or `undefined` outside a tenant request). */
  current(): TenantContext | undefined;
  /** Current tenant, or throws if called outside a tenant request. */
  currentOrThrow(): TenantContext;
  /** Run code as a specific tenant (scripts, cron jobs, tests). */
  runAsTenant<T>(tenantIdOrSlug: string, fn: () => Promise<T>): Promise<T>;
  /** Find a tenant by id or slug (`null` if it doesn't exist). */
  getTenant(tenantIdOrSlug: string): Promise<Tenant | null>;
  /** List tenants, optionally filtered, e.g. `{ status: 'active' }`. */
  listTenants(filter?: Partial<Tenant>): Promise<Tenant[]>;
  /**
   * Delete a tenant by id or slug. Throws if it doesn't exist.
   * `{ deleteData: true }` also deletes the tenant's data (see DeleteTenantOptions).
   */
  deleteTenant(tenantIdOrSlug: string, options?: DeleteTenantOptions): Promise<DeleteTenantResult>;
  /**
   * Express / Connect middleware with no setup needed:
   * `app.use(tenant.middleware())`.
   * Finds the tenant with the configured resolver, answers 401 / 403,
   * and runs the rest of the request inside the tenant context.
   */
  middleware(options?: TenantHttpMiddlewareOptions<TRequest>): ConnectMiddleware<TRequest>;
}

function buildResolver<TRequest>(
  storage: StorageAdapter,
  options: CreateTenantOptions<TRequest>,
): TenantResolverFn<TRequest> {
  const resolver = options.resolver ?? 'header';
  if (typeof resolver === 'function') return resolver;

  let builtIn: TenantResolverFn<HttpLikeRequest>;
  switch (resolver) {
    case 'header':
      builtIn = headerResolver(storage, options.headerName ?? 'x-tenant-id');
      break;
    case 'subdomain':
      builtIn = subdomainResolver(storage);
      break;
    case 'domain':
      builtIn = domainResolver(storage);
      break;
    case 'path':
      builtIn = pathResolver(storage, options.pathPosition ?? 1);
      break;
    default:
      throw new Error(
        `[tenant-core] Unknown resolver "${String(resolver)}". ` +
          `Use 'header', 'subdomain', 'domain', 'path' or a resolver function.`,
      );
  }
  return builtIn as unknown as TenantResolverFn<TRequest>;
}

/**
 * One-call setup: wires TenantManager + tenant context + resolver together.
 *
 * ```ts
 * const tenant = createTenant({ strategy: 'tenantId', resolver: 'subdomain', storage: mongooseStorage() });
 * app.use(tenant.middleware());
 * ```
 */
export function createTenant<TRequest = HttpLikeRequest>(
  options: CreateTenantOptions<TRequest>,
): TenantSetup<TRequest> {
  if (!options || !options.storage) {
    throw new Error('[tenant-core] createTenant() needs a `storage` adapter, e.g. createMongoStorage(db)');
  }

  const { storage } = options;
  const strategy: TenantStrategy = options.strategy ?? 'tenantId';
  const manager = new TenantManager({
    storage,
    database: options.database,
    auditEnabled: options.auditEnabled,
  });
  const resolver = buildResolver(storage, options);

  const addTenant = (input: AddTenantInput): Promise<Tenant> =>
    manager.createTenant({
      name: input.name,
      slug: input.slug,
      strategy: input.strategy ?? strategy,
      status: input.status ?? 'active',
      config: input.config ?? {},
      organizationId: input.organizationId,
      metadata: input.metadata,
    });

  const getTenant = async (idOrSlug: string): Promise<Tenant | null> =>
    (await manager.getTenant(idOrSlug)) ?? (await manager.getTenantBySlug(idOrSlug));

  return {
    manager,
    storage,
    strategy,
    resolver,
    addTenant,
    async ensureTenant(input) {
      const existing = await manager.getTenantBySlug(input.slug);
      return existing ?? addTenant(input);
    },
    current: () => TenantContextManager.current(),
    currentOrThrow: () => TenantContextManager.currentOrThrow(),
    runAsTenant: (tenantIdOrSlug, fn) => manager.runAsTenant(tenantIdOrSlug, fn),
    getTenant,
    listTenants: (filter) => manager.listTenants(filter),
    async deleteTenant(idOrSlug, deleteOptions) {
      const t = await getTenant(idOrSlug);
      if (!t) throw new Error(`[tenant-core] Tenant "${idOrSlug}" not found`);
      return manager.deleteTenant(t.id, deleteOptions);
    },
    middleware: (mwOptions) => createHttpTenantMiddleware(manager, resolver, mwOptions),
  };
}
