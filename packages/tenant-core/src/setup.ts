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
import { assertNotBeingDeleted } from './deleting.js';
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
import {
  assertAdapterSupports,
  isTenantDBAdapter,
  type TenantCollection,
  type TenantDBAdapter,
} from './adapter.js';
import {
  createOrgAccess,
  type OrgAccess,
  type OrgAccessOptions,
} from './org-access.js';

/** Database packages that provide a ready-made adapter (shown in the "no adapter" error). */
export const ADAPTER_PACKAGES: ReadonlyArray<{ db: string; pkg: string; factory: string; example: string }> = [
  { db: 'MongoDB', pkg: '@node-tenant/tenant-mongodb mongodb', factory: "createMongoAdapter from '@node-tenant/tenant-mongodb'", example: "'mongodb://localhost:27017/myapp'" },
  { db: 'PostgreSQL', pkg: '@node-tenant/tenant-postgres pg', factory: "createPostgresAdapter from '@node-tenant/tenant-postgres'", example: "'postgres://user:pass@localhost:5432/myapp'" },
  { db: 'MySQL', pkg: '@node-tenant/tenant-mysql mysql2', factory: "createMysqlAdapter from '@node-tenant/tenant-mysql'", example: "'mysql://user:pass@localhost:3306/myapp'" },
  { db: 'SQL Server', pkg: '@node-tenant/tenant-sqlserver mssql', factory: "createSqlServerAdapter from '@node-tenant/tenant-sqlserver'", example: "'mssql://user:pass@localhost:1433/myapp'" },
];

function noAdapterError(): Error {
  const lines = ADAPTER_PACKAGES.map(
    (a) => `  ${a.db.padEnd(11)} npm install ${a.pkg}\n${' '.repeat(14)}→ adapter: ${a.factory.split(' from ')[0]}({ connection: ${a.example} })`,
  );
  return new Error(
    '[tenant-core] createTenant() needs an `adapter` (recommended) or a `storage`.\n' +
      'Pick your database:\n' +
      lines.join('\n') +
      '\nSee: https://node-tenant.com/docs/database-support',
  );
}

/** Built-in resolver shortcuts accepted by `createTenant({ resolver })`. */
export type BuiltInResolverName = 'header' | 'subdomain' | 'domain' | 'path';

export interface CreateTenantOptions<TRequest = HttpLikeRequest> {
  /**
   * Your database (recommended), e.g. `createMongoAdapter({ connection })` or
   * `createPostgresAdapter({ connection })`. Gives you storage, `tenant.db()`,
   * provisioning and migrations, and checks the strategy at startup.
   */
  adapter?: TenantDBAdapter;
  /** Advanced / manual wiring: where tenant records live (e.g. `createMongoStorage(db)`). */
  storage?: StorageAdapter;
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
  /**
   * For `resolver: 'subdomain'`: your own domain, e.g. `'myapp.com'`. Only `<slug>.myapp.com` is a tenant.
   * Without it the first part of ANY host is read, so `acme.attacker.net` is "acme".
   */
  baseDomain?: string;
  /** URL segment used by the `'path'` shortcut (1 = first segment). Default: `1`. */
  pathPosition?: number;
  /** Advanced / manual wiring: database adapter for the `'schema'` / `'database'` strategies. */
  database?: DatabaseAdapter;
  /** Write audit logs for lifecycle actions. Default: `true`. */
  auditEnabled?: boolean;
  /**
   * Organization admins who switch between the tenants of ONE organization.
   * Your app provides `getRole(userId, organizationId)` and a `secret` to sign switch
   * tokens. The library never stores users. Enables `listMyTenants()`, `switchTenant()`,
   * `verifySwitch()` and `orgAdminMiddleware()`. Switch audits are always written.
   */
  orgAccess?: OrgAccessOptions;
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
  /** The database adapter, if you passed one. */
  adapter: TenantDBAdapter | undefined;
  /**
   * The common data API — the SAME code on every database:
   * `await tenant.db('users').find({ active: true })`. Always uses the current tenant.
   * Needs `adapter` in createTenant().
   */
  db<T extends object = Record<string, unknown>>(collection: string): TenantCollection<T>;
  /** Run the adapter's migrations for one tenant (or all with `migrateAll`). */
  migrate(tenantIdOrSlug: string, folder?: string): Promise<void>;
  migrateAll(folder?: string): Promise<void>;
  /** Close the adapter's connections (scripts, tests). */
  close(): Promise<void>;
  /** Active tenants this user may switch to (orgAdmin of their organization). Needs `orgAccess`. */
  listMyTenants: OrgAccess['listMyTenants'];
  /** Check access and return a signed switch token for ONE tenant. Throws OrgAccessDeniedError. Needs `orgAccess`. */
  switchTenant: OrgAccess['switchTenant'];
  /** Re-check a switch token for this request (framework-free). Needs `orgAccess`. */
  verifySwitch: OrgAccess['verifySwitch'];
  /** Connect / Express middleware for organization-admin routes. Needs `orgAccess`. */
  orgAdminMiddleware: OrgAccess['orgAdminMiddleware'];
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
      // only in production: on localhost any host is fine
      if (!options.baseDomain && process.env['NODE_ENV'] === 'production') {
        console.warn("[tenant-core] resolver: 'subdomain' without baseDomain reads any host. Set baseDomain: 'yourdomain.com'.");
      }
      builtIn = subdomainResolver(storage, { baseDomain: options.baseDomain });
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
  if (!options || (!options.storage && !options.adapter)) throw noAdapterError();
  if (options.adapter && !isTenantDBAdapter(options.adapter)) {
    throw new Error(
      '[tenant-core] `adapter` is not a TenantDBAdapter. Did you pass a storage adapter? Use `storage:` for that, ' +
        'or a factory like createMongoAdapter({ connection }).',
    );
  }

  const adapter = options.adapter;
  const strategy: TenantStrategy = options.strategy ?? 'tenantId';
  // Fail at STARTUP (never at query time) if the database can't run this strategy.
  if (adapter) assertAdapterSupports(adapter, strategy);

  const storage = options.storage ?? adapter!.storage;
  const database: DatabaseAdapter | undefined =
    options.database ??
    (adapter
      ? {
          createTenantDatabase: (t) => adapter.provision(t),
          deleteTenantDatabase: (t) => adapter.deprovision(t),
          switchTenant: (t) => adapter.switchTo(t),
          migrateTenant: (t, folder) => adapter.migrate(t, folder),
          migrateAll: (folder) => adapter.migrateAll(folder),
          seedTenant: async () => {
            throw new Error('[tenant-core] seedTenant is not part of TenantDBAdapter. Use tenant.runAsTenant() + tenant.db().');
          },
        }
      : undefined);
  const manager = new TenantManager({
    storage,
    database,
    auditEnabled: options.auditEnabled,
    dataCleaners: adapter ? [(t) => adapter.deleteTenantData(t)] : [],
  });
  const resolver = buildResolver(storage, options);
  // Checked at startup (secret length, getRole is a function).
  const orgAccess = options.orgAccess
    ? createOrgAccess(manager, options.orgAccess, { tenantHeaderName: options.headerName ?? 'x-tenant-id' })
    : undefined;
  const needOrgAccess = (): OrgAccess => {
    if (!orgAccess) {
      throw new Error(
        '[tenant-core] Organization admin switching needs `orgAccess` in createTenant(): ' +
          '{ getRole(userId, organizationId), secret }. See: https://node-tenant.com/docs/organizations',
      );
    }
    return orgAccess;
  };

  const addTenant = async (input: AddTenantInput, internal?: Parameters<TenantManager['createTenant']>[1]): Promise<Tenant> => {
    if (adapter && input.strategy) assertAdapterSupports(adapter, input.strategy);
    return manager.createTenant({
      name: input.name,
      slug: input.slug,
      strategy: input.strategy ?? strategy,
      status: input.status ?? 'active',
      config: input.config ?? {},
      organizationId: input.organizationId,
      metadata: input.metadata,
    }, internal);
  };

  const ensuring = new Map<string, Promise<Tenant>>();
  const provisioned = new Set<string>(); // tenant ids checked by this process
  const ensureTenant = async (input: AddTenantInput): Promise<Tenant> => {
    let tenant = await manager.getTenantBySlug(input.slug);
    if (!tenant) {
      try {
        return await addTenant(input, {
          keepRecordOnFailure: !!adapter && !options.database, // the next call creates what is missing (below)
          onReady: (t) => provisioned.add(t.id),
        });
      } catch (err) {
        // Another server created it at the same moment: use that one. Any other error is a real one.
        if (!/slug .*already exists/i.test((err as Error | null)?.message ?? '')) throw err;
        tenant = await manager.getTenantBySlug(input.slug);
        if (!tenant) throw err;
      }
    }
    assertNotBeingDeleted(tenant);
    // The record can exist before its schema / database does (another server is still creating it, or the
    // process stopped in between). provision() creates only what is missing. Once per process.
    if (adapter && !options.database && tenant.strategy !== 'tenantId' && !provisioned.has(tenant.id)) {
      await adapter.provision(tenant, { existing: true });
      provisioned.add(tenant.id);
    }
    return tenant;
  };

  const getTenant = async (idOrSlug: string): Promise<Tenant | null> =>
    (await manager.getTenant(idOrSlug)) ?? (await manager.getTenantBySlug(idOrSlug));

  return {
    manager,
    storage,
    strategy,
    resolver,
    addTenant: (input) => addTenant(input),
    async ensureTenant(input) {
      // Calls in this process share one attempt.
      let running = ensuring.get(input.slug);
      if (running) {
        // Called from a plugin's onTenantCreate, waiting for that attempt would wait forever. It is ready already.
        const t = await manager.getTenantBySlug(input.slug);
        if (t && provisioned.has(t.id)) return t;
        running = ensuring.get(input.slug);
      }
      if (!running) {
        running = ensureTenant(input).finally(() => ensuring.delete(input.slug));
        ensuring.set(input.slug, running);
      }
      return running;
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
    adapter,
    db<T extends object = Record<string, unknown>>(collection: string): TenantCollection<T> {
      if (!adapter) {
        throw new Error('[tenant-core] tenant.db() needs `adapter` in createTenant(), e.g. createMongoAdapter({ connection }).');
      }
      return adapter.collection<T>(collection, () => TenantContextManager.currentOrThrow());
    },
    async migrate(idOrSlug, folder) {
      const t = await getTenant(idOrSlug);
      if (!t) throw new Error(`[tenant-core] Tenant "${idOrSlug}" not found`);
      if (!database) throw new Error('[tenant-core] migrate() needs `adapter` in createTenant().');
      await database.migrateTenant(t, folder);
    },
    async migrateAll(folder) {
      if (!database) throw new Error('[tenant-core] migrateAll() needs `adapter` in createTenant().');
      await database.migrateAll(folder);
    },
    async close() {
      await adapter?.close();
    },
    listMyTenants: (userId, organizationId) => needOrgAccess().listMyTenants(userId, organizationId),
    switchTenant: (userId, tenantIdOrSlug, o) => needOrgAccess().switchTenant(userId, tenantIdOrSlug, o),
    verifySwitch: (input) => needOrgAccess().verifySwitch(input),
    orgAdminMiddleware: (o) => needOrgAccess().orgAdminMiddleware(o),
  };
}
