import type { StorageAdapter, Tenant, TenantContext, TenantStrategy } from './types.js';

// ─────────────────────────────────────────────────────────────────────────────
// TenantDBAdapter — the ONE contract every database package implements.
// Types only: tenant-core never imports a database driver.
// ─────────────────────────────────────────────────────────────────────────────

/** What a database can do. Read at startup by createTenant(). */
export interface AdapterCapabilities {
  /** One shared database, every row has a tenant id. All adapters: true. */
  tenantId: boolean;
  /** One schema per tenant (PostgreSQL, SQL Server). MySQL / MongoDB: false. */
  schema: boolean;
  /** One database per tenant. All adapters: true. */
  database: boolean;
  /** `true` = adapter runs migration files; `'external'` = use your own tool (MongoDB). */
  migrations: boolean | 'external';
}

/** Equality filter for the common data API: `{ name: 'Rahul', active: true }`. */
export type TenantDataFilter = Record<string, string | number | boolean | null>;

/** A stored document: your fields plus a string `id`. */
export type TenantDocument<T extends object = Record<string, unknown>> = T & { id: string };

export interface TenantFindOptions {
  /** Max documents to return. */
  limit?: number;
  /** Sort by one field: `{ name: 1 }` (ascending) or `{ name: -1 }` (descending). */
  sort?: Record<string, 1 | -1>;
}

/**
 * The common, tenant-scoped data API. The SAME code works on every database.
 * Every call uses the CURRENT tenant (from tenant.middleware() / runAsTenant()).
 */
export interface TenantCollection<T extends object = Record<string, unknown>> {
  insert(doc: T): Promise<TenantDocument<T>>;
  find(filter?: TenantDataFilter, options?: TenantFindOptions): Promise<Array<TenantDocument<T>>>;
  findOne(filter: TenantDataFilter): Promise<TenantDocument<T> | null>;
  /** Merge `patch` into every matching document. Returns how many changed. */
  update(filter: TenantDataFilter, patch: Partial<T>): Promise<number>;
  /** Returns how many were deleted. */
  delete(filter: TenantDataFilter): Promise<number>;
  count(filter?: TenantDataFilter): Promise<number>;
}

export interface TenantDBAdapter<TQuery = unknown, TConnection = unknown> {
  /** Short id, e.g. `'postgres'`. */
  readonly name: string;
  /** Human name for messages, e.g. `'PostgreSQL'`. */
  readonly displayName: string;
  /** Package to install, e.g. `'@node-tenant/tenant-postgres'`. */
  readonly packageName: string;
  /** Honest list of supported strategies and migration support. */
  readonly capabilities: AdapterCapabilities;
  /** If a strategy is unsupported, the reason shown in the startup error. */
  readonly unsupportedReason?: Partial<Record<TenantStrategy | 'migrations', string>>;

  // ── Storage layer: the list of tenants (same as StorageAdapter) ──────────
  readonly storage: StorageAdapter;

  // ── Data layer ───────────────────────────────────────────────────────────
  /** tenantId strategy: add the tenant to a native query/filter. */
  scope(query: TQuery, tenantId: string): TQuery;
  /** schema / database strategy: a connection (pool, Db, …) for that tenant. */
  switchTo(tenant: Tenant): Promise<TConnection>;
  /** Create the tenant's schema / database (called when a tenant is created). */
  /** `existing`: the tenant record was already there, so an unmarked schema / database is its own. */
  provision(tenant: Tenant, options?: { existing?: boolean }): Promise<void>;
  /** Drop the tenant's schema / database (called when a tenant is deleted). */
  deprovision(tenant: Tenant): Promise<void>;
  /** The common data API for one collection / table. */
  collection<T extends object = Record<string, unknown>>(
    name: string,
    getContext: () => TenantContext,
  ): TenantCollection<T>;
  /** Delete all common-data-API documents of a tenant (tenantId strategy). Returns how many. */
  deleteTenantData(tenant: Tenant): Promise<number>;

  // ── Migrations ───────────────────────────────────────────────────────────
  migrate(tenant: Tenant, folder?: string): Promise<void>;
  migrateAll(folder?: string): Promise<void>;

  /** Close all connections. */
  close(): Promise<void>;
}

/** Shape every database package's factory accepts. */
export interface TenantAdapterOptions {
  /** Connection string, e.g. `'postgres://user:pass@localhost:5432/myapp'`. */
  connection: string;
  /** Prefix for per-tenant databases / schemas. Default: `'tenant_'`. */
  dbPrefix?: string;
  /** Folder with migration files (SQL adapters). */
  migrationsFolder?: string;
}

/** Thrown at startup when the chosen strategy is not supported by the adapter. */
export class UnsupportedStrategyError extends Error {
  constructor(adapter: Pick<TenantDBAdapter, 'displayName' | 'capabilities' | 'unsupportedReason'>, strategy: TenantStrategy) {
    const supported = (['tenantId', 'schema', 'database'] as const).filter((s) => adapter.capabilities[s]);
    const reason = adapter.unsupportedReason?.[strategy];
    super(
      `${adapter.displayName} does not support the '${strategy}' strategy${reason ? ` (${reason})` : ''}. ` +
        `Use strategy: ${supported.map((s) => `'${s}'`).join(' or ')}. See: https://node-tenant.com/docs/database-support`,
    );
    this.name = 'UnsupportedStrategyError';
  }
}

/** Throw UnsupportedStrategyError if `adapter` can't run `strategy`. */
export function assertAdapterSupports(
  adapter: Pick<TenantDBAdapter, 'displayName' | 'capabilities' | 'unsupportedReason'>,
  strategy: TenantStrategy,
): void {
  if (!adapter.capabilities[strategy]) throw new UnsupportedStrategyError(adapter, strategy);
}

/** Structural check used by createTenant() to tell an adapter from a plain StorageAdapter. */
export function isTenantDBAdapter(value: unknown): value is TenantDBAdapter {
  const v = value as Partial<TenantDBAdapter> | null;
  return !!v && typeof v === 'object' && !!v.capabilities && !!v.storage && typeof v.collection === 'function';
}
