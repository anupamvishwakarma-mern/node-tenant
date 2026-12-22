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
import { DELETING, assertNotBeingDeleted } from './deleting.js';
import { getTenantDataCleaners, type TenantDataCleaner } from './cleanup.js';
import {
  OrganizationNotEmptyError,
  OrganizationNotFoundError,
  OrganizationSlugTakenError,
  TenantInOtherOrganizationError,
  assertValidOrganizationSlug,
  type DeleteOrganizationOptions,
} from './organizations.js';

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

  async createTenant(
    data: Omit<Tenant, 'id' | 'createdAt' | 'updatedAt'>,
    /** For ensureTenant(), which repairs a tenant without a database on the next call. */
    internal: { keepRecordOnFailure?: boolean; onReady?: (tenant: Tenant) => void } = {},
  ): Promise<Tenant> {
    // Validate BEFORE the slug touches storage or any database/SQL name.
    assertValidTenantSlug(data.slug);

    const existing = await this.storage.getTenantBySlug(data.slug);
    if (existing) {
      throw new Error(`[tenant-core] Tenant slug "${data.slug}" already exists`);
    }
    if (data.organizationId) await this.requireOrganization(data.organizationId);

    const tenant = await this.storage.createTenant(data);

    if (this.database && (tenant.strategy === 'database' || tenant.strategy === 'schema')) {
      try {
        await this.database.createTenantDatabase(tenant);
      } catch (err) {
        // addTenant(): a tenant without its database must not stay in the list. ensureTenant() keeps it, because
        // another server may already use this record and have created the database.
        // The database itself is not dropped: it may have existed before.
        const keep = internal.keepRecordOnFailure && (err as { code?: string } | null)?.code !== 'TENANT_NAME_RESERVED';
        if (!keep) await this.storage.deleteTenant(tenant.id).catch((cleanupErr: unknown) => {
          console.error(`[tenant-core] Could not remove tenant "${tenant.slug}" after its database failed:`, cleanupErr);
        });
        throw err;
      }
    }
    internal.onReady?.(tenant);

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
    if (data.organizationId) {
      // Same rules as attachTenant(): the organization must exist, and a tenant never
      // moves silently from one organization to another.
      const current = await this.requireTenant(id);
      await this.requireOrganization(data.organizationId);
      if (current.organizationId && current.organizationId !== data.organizationId) {
        throw new TenantInOtherOrganizationError(current.id, current.organizationId);
      }
    }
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

    const ownDatabase = this.database && (tenant.strategy === 'database' || tenant.strategy === 'schema');
    if (ownDatabase) {
      // Stop the tenant first: a request that still writes would create its database again (MongoDB).
      // If a later step fails, the tenant stays stopped, and deleteTenant() can be called again.
      try {
        await this.storage.updateTenant(id, { status: 'inactive', metadata: { ...tenant.metadata, [DELETING]: true } });
      } catch (err) {
        if (await this.storage.getTenant(id)) throw err;
        return { tenantId: id, deletedDocuments: 0 }; // another server deleted it at the same moment
      }
    }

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

    // The database first, the record last. If the drop fails, the record stays and you can try again.
    // The other way round, a new tenant with the same slug would get the old tenant's database.
    if (this.database && ownDatabase) {
      await this.database.deleteTenantDatabase(tenant);
    }

    await this.storage.deleteTenant(id);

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
    assertNotBeingDeleted(tenant);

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
   * Run `onTenantSwitch` plugin hooks and emit `tenant.switched`.
   * Called when an organization admin switches tenant (switchTenant()), so plugins
   * that keep per-tenant state (caches, AI conversations) can drop the old tenant's state.
   */
  async notifySwitched(from: TenantContext | null, to: TenantContext): Promise<void> {
    for (const plugin of this.plugins) {
      await plugin.onTenantSwitch?.(from, to);
    }
    this.emitter.emit('tenant.switched', { from, to });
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

  /**
   * Create an organization. The slug follows the tenant slug rules (`acme_group`)
   * and must be unique (OrganizationSlugTakenError).
   */
  async createOrganization(
    data: Omit<Organization, 'id' | 'createdAt' | 'updatedAt'>,
  ): Promise<Organization> {
    assertValidOrganizationSlug(data.slug);
    if (await this.getOrganizationBySlug(data.slug)) throw new OrganizationSlugTakenError(data.slug);
    let org: Organization;
    try {
      org = await this.storage.createOrganization(data);
    } catch (err) {
      // Two requests at once: the database's unique index stops the second one.
      if (await this.getOrganizationBySlug(data.slug)) throw new OrganizationSlugTakenError(data.slug);
      throw err;
    }
    this.emitter.emit('organization.created', org);
    return org;
  }

  async getOrganization(id: string): Promise<Organization | null> {
    return this.storage.getOrganization(id);
  }

  /** Find an organization by its slug (`null` if there is none). */
  async getOrganizationBySlug(slug: string): Promise<Organization | null> {
    if (typeof slug !== 'string' || !slug) return null;
    return (await this.storage.listOrganizations()).find((o) => o.slug === slug) ?? null;
  }

  async updateOrganization(id: string, data: Partial<Organization>): Promise<Organization> {
    await this.requireOrganization(id);
    const { id: _id, createdAt: _c, updatedAt: _u, ...patch } = data;
    void _id; void _c; void _u;
    if (patch.slug !== undefined) {
      assertValidOrganizationSlug(patch.slug);
      const other = await this.getOrganizationBySlug(patch.slug);
      if (other && other.id !== id) throw new OrganizationSlugTakenError(patch.slug);
    }
    let org: Organization;
    try {
      org = await this.storage.updateOrganization(id, patch);
    } catch (err) {
      const other = patch.slug ? await this.getOrganizationBySlug(patch.slug) : null;
      if (other && other.id !== id) throw new OrganizationSlugTakenError(patch.slug!);
      throw err;
    }
    this.emitter.emit('organization.updated', org);
    return org;
  }

  /**
   * Delete an organization. By default this is REFUSED while the organization still
   * has tenants (OrganizationNotEmptyError). `{ detachTenants: true }` first clears
   * `organizationId` on those tenants (the tenants and their data stay).
   */
  async deleteOrganization(id: string, options: DeleteOrganizationOptions = {}): Promise<void> {
    await this.requireOrganization(id);
    const tenants = await this.storage.listTenants({ organizationId: id });
    if (tenants.length > 0 && !options.detachTenants) {
      throw new OrganizationNotEmptyError(id, tenants.map((t) => t.id));
    }
    for (const t of tenants) await this.detachTenant(t.id);
    await this.storage.deleteOrganization(id);
    this.emitter.emit('organization.deleted', { organizationId: id });
    if (this.auditEnabled) {
      for (const t of tenants) {
        await this.storage.createAuditLog({
          tenantId: t.id,
          action: 'organization.deleted',
          metadata: { organizationId: id },
        });
      }
    }
  }

  async listOrganizations(): Promise<Organization[]> {
    return this.storage.listOrganizations();
  }

  /** All tenants that belong to an organization. Throws if the organization does not exist. */
  async getTenantsForOrg(organizationId: string): Promise<Tenant[]> {
    await this.requireOrganization(organizationId);
    return this.storage.listTenants({ organizationId });
  }

  /**
   * Put a tenant in an organization. Both must exist. Calling it again with the same
   * organization is a no-op. A tenant in ANOTHER organization must be detached first
   * (TenantInOtherOrganizationError) — moving access between companies is never silent.
   */
  async attachTenant(tenantId: string, organizationId: string): Promise<Tenant> {
    const tenant = await this.requireTenant(tenantId);
    await this.requireOrganization(organizationId);
    if (tenant.organizationId === organizationId) return tenant;
    if (tenant.organizationId) throw new TenantInOtherOrganizationError(tenant.id, tenant.organizationId);
    const updated = await this.storage.updateTenant(tenant.id, { organizationId });
    this.emitter.emit('organization.tenant.attached', { organizationId, tenantId: tenant.id });
    if (this.auditEnabled) {
      await this.storage.createAuditLog({
        tenantId: tenant.id,
        action: 'organization.tenant.attached',
        metadata: { organizationId },
      });
    }
    return updated;
  }

  /** Remove a tenant from its organization (no-op if it has none). The tenant and its data stay. */
  async detachTenant(tenantId: string): Promise<Tenant> {
    const tenant = await this.requireTenant(tenantId);
    const organizationId = tenant.organizationId;
    if (!organizationId) return tenant;
    // `null` (not `undefined`) so every storage really clears the field:
    // Prisma ignores `undefined` and the Mongo driver drops it.
    const updated = await this.storage.updateTenant(tenant.id, { organizationId: null } as unknown as Partial<Tenant>);
    if (updated.organizationId === null) delete (updated as Partial<Tenant>).organizationId;
    this.emitter.emit('organization.tenant.detached', { organizationId, tenantId: tenant.id });
    if (this.auditEnabled) {
      await this.storage.createAuditLog({
        tenantId: tenant.id,
        action: 'organization.tenant.detached',
        metadata: { organizationId },
      });
    }
    return updated;
  }

  private async requireOrganization(id: string): Promise<Organization> {
    const org = typeof id === 'string' && id ? await this.storage.getOrganization(id) : null;
    if (!org) throw new OrganizationNotFoundError(String(id));
    return org;
  }

  private async requireTenant(id: string): Promise<Tenant> {
    const tenant = typeof id === 'string' && id ? await this.storage.getTenant(id) : null;
    if (!tenant) throw new Error(`[tenant-core] Tenant "${String(id)}" not found`);
    return tenant;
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
