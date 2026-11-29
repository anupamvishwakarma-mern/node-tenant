import { randomUUID } from 'node:crypto';
import type {
  Tenant,
  Organization,
  TenantRelationship,
  ResourceShare,
  StorageAdapter,
  DatabaseAdapter,
  TenantPlugin,
  TenantManagerInterface,
  TenantEventName,
  TenantEventListener,
  Permission,
  RelationshipType,
  TenantContext,
} from './types.js';
import { TenantEventEmitter } from './events.js';
import { TenantContextManager } from './context.js';
import { PermissionEngine } from './permissions.js';
import { assertValidTenantSlug } from './slug.js';
import { getTenantDataCleaners, type TenantDataCleaner } from './cleanup.js';

export interface DeleteTenantOptions {
  /**
   * Also delete the tenant's data (default `false`).
   * Runs every registered data cleaner (e.g. all Mongoose models using tenantIdPlugin)
   * inside the tenant's context BEFORE the tenant record is removed. If a cleaner
   * fails, the tenant record is kept, so you can fix the problem and retry.
   */
  deleteData?: boolean;
}

export interface DeleteTenantResult {
  tenantId: string;
  /** Documents/rows removed by data cleaners (0 when `deleteData` is false). */
  deletedDocuments: number;
}

export interface TenantManagerOptions {
  storage: StorageAdapter;
  /** Data cleaners for this manager only (used with deleteTenant({ deleteData: true })), run after the global ones. */
  dataCleaners?: TenantDataCleaner[];
  database?: DatabaseAdapter;
  auditEnabled?: boolean;
}

export class TenantManager implements TenantManagerInterface {
  readonly storage: StorageAdapter;
  readonly database: DatabaseAdapter | undefined;
  private readonly dataCleaners: TenantDataCleaner[];
  private readonly emitter = new TenantEventEmitter();
  private readonly plugins: TenantPlugin[] = [];
  private readonly auditEnabled: boolean;

  constructor(options: TenantManagerOptions) {
    this.storage = options.storage;
    this.database = options.database;
    this.dataCleaners = options.dataCleaners ?? [];
    this.auditEnabled = options.auditEnabled ?? true;
  }

  // ─── Plugin system ──────────────────────────────────────────────────────────

  use(plugin: TenantPlugin): this {
    this.plugins.push(plugin);
    void Promise.resolve(plugin.onInstall?.(this)).catch((err: unknown) => {
      console.error(`[tenant-core] Plugin "${plugin.name}" onInstall error:`, err);
    });
    return this;
  }

  on<K extends TenantEventName>(event: K, listener: TenantEventListener<K>): this {
    this.emitter.on(event, listener);
    return this;
  }

  emit<K extends TenantEventName>(event: K, payload: Parameters<TenantEventEmitter['emit']>[1]): void {
    // @ts-expect-error overloaded generics
    this.emitter.emit(event, payload);
  }

  // ─── Tenant CRUD ────────────────────────────────────────────────────────────

  async createTenant(data: Omit<Tenant, 'id' | 'createdAt' | 'updatedAt'>): Promise<Tenant> {
    // Validate BEFORE the slug touches storage or any database/SQL name.
    assertValidTenantSlug(data.slug);

    const existing = await this.storage.getTenantBySlug(data.slug);
    if (existing) {
      throw new Error(`[tenant-core] Tenant slug "${data.slug}" already exists`);
    }

    const tenant = await this.storage.createTenant(data);

    if (this.database && (tenant.strategy === 'database' || tenant.strategy === 'schema')) {
      await this.database.createTenantDatabase(tenant);
    }

    for (const plugin of this.plugins) {
      await plugin.onTenantCreate?.(tenant);
    }

    this.emitter.emit('tenant.created', tenant);

    if (this.auditEnabled) {
      await this.storage.createAuditLog({
        tenantId: tenant.id,
        action: 'tenant.created',
        metadata: { slug: tenant.slug },
      });
    }

    return tenant;
  }

  async updateTenant(id: string, data: Partial<Tenant>): Promise<Tenant> {
    if (data.slug !== undefined) assertValidTenantSlug(data.slug);
    const tenant = await this.storage.updateTenant(id, data);

    for (const plugin of this.plugins) {
      await plugin.onTenantUpdate?.(tenant);
    }

    this.emitter.emit('tenant.updated', tenant);
    return tenant;
  }

  async deleteTenant(id: string, options: DeleteTenantOptions = {}): Promise<DeleteTenantResult> {
    const tenant = await this.storage.getTenant(id);
    if (!tenant) throw new Error(`Tenant ${id} not found`);

    let deletedDocuments = 0;
    if (options.deleteData) {
      const ctx = {
        id: tenant.id,
        slug: tenant.slug,
        strategy: tenant.strategy,
        organizationId: tenant.organizationId,
        config: tenant.config,
      };
      for (const cleaner of [...getTenantDataCleaners(), ...this.dataCleaners]) {
        const n = await TenantContextManager.run(ctx, async () => await cleaner(tenant));
        if (typeof n === 'number') deletedDocuments += n;
      }
    }

    await this.storage.deleteTenant(id);

    if (this.database && (tenant.strategy === 'database' || tenant.strategy === 'schema')) {
      await this.database.deleteTenantDatabase(tenant);
    }

    for (const plugin of this.plugins) {
      await plugin.onTenantDelete?.(id);
    }

    this.emitter.emit('tenant.deleted', { tenantId: id });
    return { tenantId: id, deletedDocuments };
  }

  async getTenant(id: string): Promise<Tenant | null> {
    return this.storage.getTenant(id);
  }

  async getTenantBySlug(slug: string): Promise<Tenant | null> {
    return this.storage.getTenantBySlug(slug);
  }

  async listTenants(filter?: Partial<Tenant>): Promise<Tenant[]> {
    return this.storage.listTenants(filter);
  }

  // ─── Context ────────────────────────────────────────────────────────────────

  get current() {
    return TenantContextManager.current();
  }

  currentOrThrow() {
    return TenantContextManager.currentOrThrow();
  }

  async runAsTenant<T>(tenantIdOrSlug: string, fn: () => Promise<T>): Promise<T> {
    const tenant =
      (await this.storage.getTenant(tenantIdOrSlug)) ??
      (await this.storage.getTenantBySlug(tenantIdOrSlug));

    if (!tenant) throw new Error(`Tenant "${tenantIdOrSlug}" not found`);

    const prevCtx = TenantContextManager.current() ?? null;
    const ctx = {
      id: tenant.id,
      slug: tenant.slug,
      strategy: tenant.strategy,
      organizationId: tenant.organizationId,
      config: tenant.config,
    };

    for (const plugin of this.plugins) {
      await plugin.onTenantSwitch?.(prevCtx, ctx);
    }

    this.emitter.emit('tenant.switched', { from: prevCtx, to: ctx });

    // `async () => await fn()` so lazy thenables (e.g. a Mongoose Query returned
    // without `await`) are executed INSIDE the tenant context, not after it exits.
    return TenantContextManager.run(ctx, async () => await fn());
  }

  /**
   * Run `onTenantResolved` plugin hooks and emit `tenant.resolved`.
   * Called by framework middleware after a request's tenant is found.
   */
  async notifyResolved(ctx: TenantContext): Promise<void> {
    for (const plugin of this.plugins) {
      await plugin.onTenantResolved?.(ctx);
    }
    this.emitter.emit('tenant.resolved', ctx);
  }

  // ─── Organizations ──────────────────────────────────────────────────────────

  async createOrganization(
    data: Omit<Organization, 'id' | 'createdAt' | 'updatedAt'>,
  ): Promise<Organization> {
    const org = await this.storage.createOrganization(data);
    this.emitter.emit('organization.created', org);
    return org;
  }

  async updateOrganization(id: string, data: Partial<Organization>): Promise<Organization> {
    const org = await this.storage.updateOrganization(id, data);
    this.emitter.emit('organization.updated', org);
    return org;
  }

  async deleteOrganization(id: string): Promise<void> {
    await this.storage.deleteOrganization(id);
    this.emitter.emit('organization.deleted', { organizationId: id });
  }

  async listOrganizations(): Promise<Organization[]> {
    return this.storage.listOrganizations();
  }

  // ─── Relationships ──────────────────────────────────────────────────────────

  async createRelationship(
    sourceTenantId: string,
    targetTenantId: string,
    type: RelationshipType,
    metadata?: Record<string, unknown>,
  ): Promise<TenantRelationship> {
    const rel = await this.storage.createRelationship({
      sourceTenantId,
      targetTenantId,
      type,
      metadata,
    });
    this.emitter.emit('tenant.relationship.created', rel);
    return rel;
  }

  async getRelationships(tenantId: string): Promise<TenantRelationship[]> {
    return this.storage.getRelationships(tenantId);
  }

  async deleteRelationship(id: string): Promise<void> {
    await this.storage.deleteRelationship(id);
    this.emitter.emit('tenant.relationship.deleted', { relationshipId: id });
  }

  // ─── Resource sharing ───────────────────────────────────────────────────────

  async shareResource(
    opts: Omit<ResourceShare, 'id' | 'createdAt'>,
  ): Promise<ResourceShare> {
    const share = await this.storage.createResourceShare(opts);
    this.emitter.emit('tenant.shared', share);

    if (this.auditEnabled) {
      await this.storage.createAuditLog({
        tenantId: opts.ownerTenantId,
        action: 'resource.shared',
        resourceType: opts.resourceType,
        resourceId: opts.resourceId,
        metadata: { targetTenantId: opts.targetTenantId, permission: opts.permission },
      });
    }

    return share;
  }

  async unshareResource(shareId: string): Promise<void> {
    await this.storage.deleteResourceShare(shareId);
    this.emitter.emit('tenant.unshared', { shareId });
  }

  async getShares(filter: {
    resourceType?: string;
    resourceId?: string;
    ownerTenantId?: string;
    targetTenantId?: string;
  }): Promise<ResourceShare[]> {
    return this.storage.getResourceShares(filter);
  }

  async canAccessResource(opts: {
    tenantId: string;
    resourceType: string;
    resourceId: string;
    required: Permission;
  }): Promise<boolean> {
    return PermissionEngine.canAccess(this.storage, opts);
  }

  // ─── Migrations ─────────────────────────────────────────────────────────────

  async migrateTenant(tenantId: string, migrationPath?: string): Promise<void> {
    if (!this.database) throw new Error('No database adapter configured');
    const tenant = await this.storage.getTenant(tenantId);
    if (!tenant) throw new Error(`Tenant ${tenantId} not found`);
    await this.database.migrateTenant(tenant, migrationPath);
  }

  async migrateAll(migrationPath?: string): Promise<void> {
    if (!this.database) throw new Error('No database adapter configured');
    await this.database.migrateAll(migrationPath);
  }

  async seedTenant(
    tenantId: string,
    seedFn?: (connection: unknown) => Promise<void>,
  ): Promise<void> {
    if (!this.database) throw new Error('No database adapter configured');
    const tenant = await this.storage.getTenant(tenantId);
    if (!tenant) throw new Error(`Tenant ${tenantId} not found`);
    await this.database.seedTenant(tenant, seedFn);
  }
}
