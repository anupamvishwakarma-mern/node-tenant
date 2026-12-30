// ─── Tenant strategy ─────────────────────────────────────────────────────────

export type TenantStrategy = 'tenantId' | 'schema' | 'database';

export type TenantStatus = 'active' | 'inactive' | 'suspended';

export type RelationshipType =
  | 'organization'
  | 'collaboration'
  | 'partner'
  | 'marketplace'
  | 'support';

export type Permission = 'read' | 'write' | 'admin' | 'owner';

// ─── Core models ─────────────────────────────────────────────────────────────

export interface Organization {
  id: string;
  name: string;
  slug: string;
  metadata?: Record<string, unknown>;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface Tenant {
  id: string;
  organizationId?: string;
  name: string;
  slug: string;
  strategy: TenantStrategy;
  status: TenantStatus;
  config: Record<string, unknown>;
  metadata?: Record<string, unknown>;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface TenantDomain {
  id: string;
  tenantId: string;
  domain: string;
  isPrimary: boolean;
  createdAt?: Date;
}

export interface TenantRelationship {
  id: string;
  sourceTenantId: string;
  targetTenantId: string;
  type: RelationshipType;
  metadata?: Record<string, unknown>;
  createdAt?: Date;
}

export interface ResourceShare {
  id: string;
  resourceType: string;
  resourceId: string;
  ownerTenantId: string;
  targetTenantId: string;
  permission: Permission;
  expiresAt?: Date;
  metadata?: Record<string, unknown>;
  createdAt?: Date;
}

export interface AuditLog {
  id: string;
  tenantId: string;
  action: string;
  actorId?: string;
  resourceType?: string;
  resourceId?: string;
  metadata?: Record<string, unknown>;
  createdAt: Date;
}

// ─── Current context ──────────────────────────────────────────────────────────

export interface TenantContext {
  id: string;
  slug: string;
  strategy: TenantStrategy;
  organizationId?: string;
  config: Record<string, unknown>;
  /** Set only for an organization admin who switched into this tenant (createTenant({ orgAccess })). */
  orgAdmin?: OrgAdminSession;
}

/** A verified organization-admin switch (see createTenant({ orgAccess }) and switchTenant()). */
export interface OrgAdminSession {
  userId: string;
  organizationId: string;
  /** Random id of this switch (a new one on every switchTenant() call). */
  sessionId: string;
  expiresAt: Date;
}

// ─── Resolution ───────────────────────────────────────────────────────────────

export interface TenantResolutionResult {
  tenantId: string;
  strategy?: TenantStrategy;
}

export type TenantResolverFn<TRequest = unknown> = (
  request: TRequest,
) => Promise<TenantResolutionResult | null> | TenantResolutionResult | null;

// ─── Storage adapter ─────────────────────────────────────────────────────────

export interface StorageAdapter {
  // Tenants
  createTenant(data: Omit<Tenant, 'id' | 'createdAt' | 'updatedAt'>): Promise<Tenant>;
  getTenant(id: string): Promise<Tenant | null>;
  getTenantBySlug(slug: string): Promise<Tenant | null>;
  /** `{ organizationId: null }` must CLEAR the field (used by detachTenant). */
  updateTenant(id: string, data: Partial<Tenant>): Promise<Tenant>;
  deleteTenant(id: string): Promise<void>;
  /**
   * Set the organization only if the tenant has none or already has this one, in ONE database operation.
   * `false`: another organization has it. Without this method, two attachTenant() calls at once can both succeed.
   */
  claimOrganization?(tenantId: string, organizationId: string): Promise<boolean>;
  /** Must support `{ organizationId }` as a filter. */
  listTenants(filter?: Partial<Tenant>): Promise<Tenant[]>;

  // Organizations
  createOrganization(
    data: Omit<Organization, 'id' | 'createdAt' | 'updatedAt'>,
  ): Promise<Organization>;
  getOrganization(id: string): Promise<Organization | null>;
  updateOrganization(id: string, data: Partial<Organization>): Promise<Organization>;
  deleteOrganization(id: string): Promise<void>;
  listOrganizations(): Promise<Organization[]>;

  // Domains
  createDomain(data: Omit<TenantDomain, 'id' | 'createdAt'>): Promise<TenantDomain>;
  getDomainByHost(host: string): Promise<TenantDomain | null>;
  deleteDomain(id: string): Promise<void>;

  // Relationships
  createRelationship(
    data: Omit<TenantRelationship, 'id' | 'createdAt'>,
  ): Promise<TenantRelationship>;
  getRelationships(tenantId: string): Promise<TenantRelationship[]>;
  deleteRelationship(id: string): Promise<void>;

  // Resource shares
  createResourceShare(data: Omit<ResourceShare, 'id' | 'createdAt'>): Promise<ResourceShare>;
  getResourceShares(filter: {
    resourceType?: string;
    resourceId?: string;
    ownerTenantId?: string;
    targetTenantId?: string;
  }): Promise<ResourceShare[]>;
  deleteResourceShare(id: string): Promise<void>;

  // Audit
  createAuditLog(data: Omit<AuditLog, 'id' | 'createdAt'>): Promise<AuditLog>;
  listAuditLogs(tenantId: string, limit?: number): Promise<AuditLog[]>;
}

// ─── Database adapter ─────────────────────────────────────────────────────────

export interface DatabaseAdapter {
  createTenantDatabase(tenant: Tenant): Promise<void>;
  deleteTenantDatabase(tenant: Tenant): Promise<void>;
  switchTenant(tenant: Tenant): Promise<unknown>;
  migrateTenant(tenant: Tenant, migrationPath?: string): Promise<void>;
  migrateAll(migrationPath?: string): Promise<void>;
  seedTenant(tenant: Tenant, seedFn?: (connection: unknown) => Promise<void>): Promise<void>;
}

// ─── Plugin ───────────────────────────────────────────────────────────────────

export interface TenantPlugin {
  name: string;
  version?: string;
  onInstall?: (manager: TenantManagerInterface) => Promise<void> | void;
  onTenantCreate?: (tenant: Tenant) => Promise<void> | void;
  onTenantUpdate?: (tenant: Tenant) => Promise<void> | void;
  onTenantDelete?: (tenantId: string) => Promise<void> | void;
  onTenantResolved?: (context: TenantContext) => Promise<void> | void;
  onTenantSwitch?: (from: TenantContext | null, to: TenantContext) => Promise<void> | void;
}

// ─── Events ───────────────────────────────────────────────────────────────────

export type TenantEventMap = {
  'tenant.created': Tenant;
  'tenant.updated': Tenant;
  'tenant.deleted': { tenantId: string };
  'tenant.resolved': TenantContext;
  'tenant.switched': { from: TenantContext | null; to: TenantContext };
  'tenant.shared': ResourceShare;
  'tenant.unshared': { shareId: string };
  'tenant.relationship.created': TenantRelationship;
  'tenant.relationship.deleted': { relationshipId: string };
  'organization.created': Organization;
  'organization.updated': Organization;
  'organization.deleted': { organizationId: string };
  'organization.tenant.attached': { organizationId: string; tenantId: string };
  'organization.tenant.detached': { organizationId: string; tenantId: string };
  /** An organization admin switched to another tenant (see createTenant({ orgAccess })). */
  'organization.tenant.switched': {
    userId: string;
    organizationId: string;
    fromTenantId: string | null;
    toTenantId: string;
  };
  /** An organization admin was refused (switch or request). */
  'organization.access.denied': {
    userId: string | null;
    organizationId: string | null;
    tenantId: string | null;
    reason: string;
  };
};

export type TenantEventName = keyof TenantEventMap;

export type TenantEventListener<K extends TenantEventName> = (
  payload: TenantEventMap[K],
) => void | Promise<void>;

// ─── Manager interface ────────────────────────────────────────────────────────

export interface TenantManagerInterface {
  storage: StorageAdapter;
  use(plugin: TenantPlugin): this;
  on<K extends TenantEventName>(event: K, listener: TenantEventListener<K>): this;
  emit<K extends TenantEventName>(event: K, payload: TenantEventMap[K]): void;
}

// ─── Permission resource ──────────────────────────────────────────────────────

export interface PermissionResource {
  type: string;
  description?: string;
}

// ─── ORM helpers ─────────────────────────────────────────────────────────────

export interface TenantQueryOptions {
  tenantId?: string;
  includeShared?: boolean;
}
