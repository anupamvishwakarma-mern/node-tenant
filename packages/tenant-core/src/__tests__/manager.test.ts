import { describe, it, expect, beforeEach } from 'vitest';
import { TenantManager } from '../manager.js';
import { TenantContextManager } from '../context.js';
import { createInMemoryStorage } from './in-memory-storage.js';

describe('TenantManager', () => {
  let manager: TenantManager;

  beforeEach(() => {
    manager = new TenantManager({ storage: createInMemoryStorage() });
  });

  describe('tenant CRUD', () => {
    it('creates a tenant', async () => {
      const tenant = await manager.createTenant({
        name: 'Acme Corp',
        slug: 'acme',
        strategy: 'tenantId',
        status: 'active',
        config: {},
      });

      expect(tenant.id).toBeTruthy();
      expect(tenant.slug).toBe('acme');
      expect(tenant.status).toBe('active');
    });

    it('retrieves a tenant by slug', async () => {
      await manager.createTenant({ name: 'Acme', slug: 'acme', strategy: 'tenantId', status: 'active', config: {} });
      const found = await manager.getTenantBySlug('acme');
      expect(found?.slug).toBe('acme');
    });

    it('updates a tenant', async () => {
      const t = await manager.createTenant({ name: 'Acme', slug: 'acme', strategy: 'tenantId', status: 'active', config: {} });
      const updated = await manager.updateTenant(t.id, { status: 'suspended' });
      expect(updated.status).toBe('suspended');
    });

    it('deletes a tenant', async () => {
      const t = await manager.createTenant({ name: 'Acme', slug: 'acme', strategy: 'tenantId', status: 'active', config: {} });
      await manager.deleteTenant(t.id);
      const found = await manager.getTenant(t.id);
      expect(found).toBeNull();
    });

    it('lists tenants with filter', async () => {
      await manager.createTenant({ name: 'A', slug: 'a', strategy: 'tenantId', status: 'active', config: {} });
      await manager.createTenant({ name: 'B', slug: 'b', strategy: 'tenantId', status: 'inactive', config: {} });
      const active = await manager.listTenants({ status: 'active' });
      expect(active).toHaveLength(1);
      expect(active[0]?.slug).toBe('a');
    });
  });

  describe('context', () => {
    it('sets and retrieves tenant context via AsyncLocalStorage', async () => {
      const tenant = await manager.createTenant({ name: 'Acme', slug: 'acme', strategy: 'tenantId', status: 'active', config: {} });

      await manager.runAsTenant(tenant.id, async () => {
        const ctx = TenantContextManager.current();
        expect(ctx?.slug).toBe('acme');
        expect(ctx?.id).toBe(tenant.id);
      });
    });

    it('runs lazy thenables (e.g. an un-awaited Mongoose Query) inside the context', async () => {
      await manager.createTenant({ name: 'Acme', slug: 'acme', strategy: 'tenantId', status: 'active', config: {} });
      const lazyQuery = () =>
        ({ then: (resolve: (v: string) => void) => resolve(TenantContextManager.current()?.slug ?? 'NONE') }) as unknown as Promise<string>;
      expect(await manager.runAsTenant('acme', () => lazyQuery())).toBe('acme');
    });

    it('throws when no context is active', () => {
      expect(() => TenantContextManager.currentOrThrow()).toThrow(/No tenant context/);
    });
  });

  describe('organizations', () => {
    it('creates and retrieves an organization', async () => {
      const org = await manager.createOrganization({ name: 'HiringGo', slug: 'hiringgo' });
      expect(org.id).toBeTruthy();

      const org2 = await manager.storage.getOrganization(org.id);
      expect(org2?.slug).toBe('hiringgo');
    });
  });

  describe('relationships', () => {
    it('creates a relationship between tenants', async () => {
      const a = await manager.createTenant({ name: 'A', slug: 'a', strategy: 'tenantId', status: 'active', config: {} });
      const b = await manager.createTenant({ name: 'B', slug: 'b', strategy: 'tenantId', status: 'active', config: {} });

      const rel = await manager.createRelationship(a.id, b.id, 'partner');
      expect(rel.type).toBe('partner');

      const rels = await manager.getRelationships(a.id);
      expect(rels).toHaveLength(1);
    });
  });

  describe('resource sharing', () => {
    it('shares a resource between tenants', async () => {
      const owner = await manager.createTenant({ name: 'Owner', slug: 'owner', strategy: 'tenantId', status: 'active', config: {} });
      const target = await manager.createTenant({ name: 'Target', slug: 'target', strategy: 'tenantId', status: 'active', config: {} });

      await manager.shareResource({
        resourceType: 'candidate',
        resourceId: 'cand-001',
        ownerTenantId: owner.id,
        targetTenantId: target.id,
        permission: 'read',
      });

      const canRead = await manager.canAccessResource({
        tenantId: target.id,
        resourceType: 'candidate',
        resourceId: 'cand-001',
        required: 'read',
      });
      expect(canRead).toBe(true);

      const canWrite = await manager.canAccessResource({
        tenantId: target.id,
        resourceType: 'candidate',
        resourceId: 'cand-001',
        required: 'write',
      });
      expect(canWrite).toBe(false);
    });

    it('denies access when no share exists', async () => {
      const tenant = await manager.createTenant({ name: 'X', slug: 'x', strategy: 'tenantId', status: 'active', config: {} });
      const canRead = await manager.canAccessResource({
        tenantId: tenant.id,
        resourceType: 'candidate',
        resourceId: 'nonexistent',
        required: 'read',
      });
      expect(canRead).toBe(false);
    });
  });

  describe('plugins', () => {
    it('calls plugin lifecycle hooks', async () => {
      const events: string[] = [];

      manager.use({
        name: 'test-plugin',
        onTenantCreate: async (t) => { events.push(`created:${t.slug}`); },
        onTenantDelete: async (id) => { events.push(`deleted:${id}`); },
      });

      const t = await manager.createTenant({ name: 'X', slug: 'x', strategy: 'tenantId', status: 'active', config: {} });

      await new Promise((r) => setTimeout(r, 10));
      expect(events).toContain('created:x');

      await manager.deleteTenant(t.id);
      await new Promise((r) => setTimeout(r, 10));
      expect(events).toContain(`deleted:${t.id}`);
    });
  });

  describe('events', () => {
    it('emits tenant.created event', async () => {
      let emitted = false;
      manager.on('tenant.created', () => { emitted = true; });

      await manager.createTenant({ name: 'X', slug: 'x', strategy: 'tenantId', status: 'active', config: {} });
      await new Promise((r) => setTimeout(r, 10));
      expect(emitted).toBe(true);
    });
  });
});
