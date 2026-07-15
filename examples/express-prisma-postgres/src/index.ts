/**
 * Example: Express + Prisma + PostgreSQL multi-tenant app
 *
 * Demonstrates:
 * - Tenant resolution from subdomain
 * - Tenant-scoped Prisma queries (tenantId strategy)
 * - Resource sharing between tenants
 * - Organizations
 */

import express from 'express';
import { PrismaClient } from '@prisma/client';
import { TenantManager } from '@node-tenant/tenant-core';
import { tenantMiddleware, subdomainResolver, getCurrentTenant } from '@node-tenant/tenant-express';
import { createPrismaStorage } from '@node-tenant/tenant-storage-prisma';
import { useTenantPrisma } from '@node-tenant/tenant-prisma';

// ── Bootstrap ─────────────────────────────────────────────────────────────────

const prisma = new PrismaClient();
const storage = createPrismaStorage(prisma);

const manager = new TenantManager({ storage, auditEnabled: true });

// Log all tenant events
manager.on('tenant.created', (t) => console.log('[event] tenant.created', t.slug));
manager.on('tenant.resolved', (ctx) => console.log('[event] tenant.resolved', ctx.slug));
manager.on('tenant.shared', (s) => console.log('[event] resource shared', s.id));

// ── Express app ───────────────────────────────────────────────────────────────

const app = express();
app.use(express.json());

// Resolve tenant from subdomain: acme.localhost → acme
app.use(
  tenantMiddleware({
    manager,
    resolver: subdomainResolver(storage),
    required: false, // allow public routes
  }),
);

// ── Public routes ─────────────────────────────────────────────────────────────

app.get('/health', (_req, res) => {
  res.json({ ok: true });
});

// ── Tenant-aware routes ───────────────────────────────────────────────────────

app.get('/me', (req, res) => {
  const ctx = getCurrentTenant();
  res.json({ tenant: ctx });
});

/**
 * List users scoped to the active tenant.
 * With tenantId strategy, useTenantPrisma() auto-injects WHERE tenant_id = ?
 */
app.get('/users', async (_req, res, next) => {
  try {
    const db = useTenantPrisma(prisma);
    const users = await (db as any).user.findMany();
    res.json(users);
  } catch (err) {
    next(err);
  }
});

/**
 * Share a candidate resource with another tenant.
 */
app.post('/share', async (req, res, next) => {
  try {
    const ctx = getCurrentTenant();
    const { resourceId, targetTenantSlug, permission } = req.body as {
      resourceId: string;
      targetTenantSlug: string;
      permission: 'read' | 'write' | 'admin';
    };

    const targetTenant = await manager.getTenantBySlug(targetTenantSlug);
    if (!targetTenant) {
      res.status(404).json({ error: 'Target tenant not found' });
      return;
    }

    const share = await manager.shareResource({
      resourceType: 'candidate',
      resourceId,
      ownerTenantId: ctx.id,
      targetTenantId: targetTenant.id,
      permission,
    });

    res.json(share);
  } catch (err) {
    next(err);
  }
});

/**
 * Check if the current tenant can access a resource.
 */
app.get('/access/:resourceType/:resourceId', async (req, res, next) => {
  try {
    const ctx = getCurrentTenant();
    const { resourceType, resourceId } = req.params as { resourceType: string; resourceId: string };

    const canRead = await manager.canAccessResource({
      tenantId: ctx.id,
      resourceType,
      resourceId,
      required: 'read',
    });

    res.json({ canRead, tenantId: ctx.id });
  } catch (err) {
    next(err);
  }
});

// ── Admin: provision tenants ──────────────────────────────────────────────────

app.post('/admin/tenants', async (req, res, next) => {
  try {
    const { name, slug, strategy, organizationId } = req.body as {
      name: string;
      slug: string;
      strategy?: 'tenantId' | 'schema' | 'database';
      organizationId?: string;
    };

    const tenant = await manager.createTenant({
      name,
      slug,
      strategy: strategy ?? 'tenantId',
      status: 'active',
      organizationId,
      config: {},
    });

    res.status(201).json(tenant);
  } catch (err) {
    next(err);
  }
});

app.patch('/admin/tenants/:id', async (req, res, next) => {
  try {
    const { id } = req.params as { id: string };
    const tenant = await manager.updateTenant(id, req.body as any);
    res.json(tenant);
  } catch (err) {
    next(err);
  }
});

app.delete('/admin/tenants/:id', async (req, res, next) => {
  try {
    const { id } = req.params as { id: string };
    await manager.deleteTenant(id);
    res.json({ deleted: true, id });
  } catch (err) {
    next(err);
  }
});

app.get('/admin/tenants', async (_req, res, next) => {
  try {
    const tenants = await manager.listTenants();
    res.json(tenants);
  } catch (err) {
    next(err);
  }
});

app.post('/admin/relationships', async (req, res, next) => {
  try {
    const { sourceTenantId, targetTenantId, type } = req.body as {
      sourceTenantId: string;
      targetTenantId: string;
      type: 'organization' | 'collaboration' | 'partner' | 'marketplace' | 'support';
    };
    const rel = await manager.createRelationship(sourceTenantId, targetTenantId, type);
    res.status(201).json(rel);
  } catch (err) {
    next(err);
  }
});

app.get('/admin/relationships/:tenantId', async (req, res, next) => {
  try {
    const { tenantId } = req.params as { tenantId: string };
    const rels = await manager.getRelationships(tenantId);
    res.json(rels);
  } catch (err) {
    next(err);
  }
});

app.get('/admin/audit/:tenantId', async (req, res, next) => {
  try {
    const { tenantId } = req.params as { tenantId: string };
    const logs = await manager.storage.listAuditLogs(tenantId);
    res.json(logs);
  } catch (err) {
    next(err);
  }
});

app.post('/admin/organizations', async (req, res, next) => {
  try {
    const { name, slug } = req.body as { name: string; slug: string };
    const org = await manager.createOrganization({ name, slug });
    res.status(201).json(org);
  } catch (err) {
    next(err);
  }
});

// ── Start ─────────────────────────────────────────────────────────────────────

const PORT = process.env['PORT'] ?? 3000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  console.log('Try: curl -H "Host: acme.localhost" http://localhost:3000/me');
});
