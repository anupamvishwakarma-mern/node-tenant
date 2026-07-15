import type { TenantManager, Organization, Tenant } from '@node-tenant/tenant-core';

export type { Organization };

/**
 * High-level helper for managing organizations and their member tenants.
 */
export class OrganizationManager {
  constructor(private readonly manager: TenantManager) {}

  async create(data: Omit<Organization, 'id' | 'createdAt' | 'updatedAt'>): Promise<Organization> {
    return this.manager.createOrganization(data);
  }

  async update(id: string, data: Partial<Organization>): Promise<Organization> {
    return this.manager.updateOrganization(id, data);
  }

  async delete(id: string): Promise<void> {
    return this.manager.deleteOrganization(id);
  }

  async list(): Promise<Organization[]> {
    return this.manager.listOrganizations();
  }

  async get(id: string): Promise<Organization | null> {
    return this.manager.storage.getOrganization(id);
  }

  /**
   * List all tenants belonging to an organization.
   */
  async getTenantsForOrg(organizationId: string): Promise<Tenant[]> {
    return this.manager.listTenants({ organizationId } as Partial<Tenant>);
  }

  /**
   * Attach a tenant to an organization.
   */
  async attachTenant(tenantId: string, organizationId: string): Promise<Tenant> {
    return this.manager.updateTenant(tenantId, { organizationId });
  }

  /**
   * Detach a tenant from its organization.
   */
  async detachTenant(tenantId: string): Promise<Tenant> {
    return this.manager.updateTenant(tenantId, { organizationId: undefined });
  }

  /**
   * Create an organization and provision its first tenant atomically.
   */
  async createWithTenant(opts: {
    orgName: string;
    orgSlug: string;
    tenantName: string;
    tenantSlug: string;
    strategy?: Tenant['strategy'];
    metadata?: Record<string, unknown>;
  }): Promise<{ organization: Organization; tenant: Tenant }> {
    const organization = await this.create({
      name: opts.orgName,
      slug: opts.orgSlug,
      metadata: opts.metadata,
    });

    const tenant = await this.manager.createTenant({
      name: opts.tenantName,
      slug: opts.tenantSlug,
      organizationId: organization.id,
      strategy: opts.strategy ?? 'tenantId',
      status: 'active',
      config: {},
    });

    return { organization, tenant };
  }
}
