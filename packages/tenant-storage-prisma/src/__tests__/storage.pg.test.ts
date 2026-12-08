/**
 * createPrismaStorage on REAL PostgreSQL (same cases as tenant-storage-mongodb).
 * Opt-in: set TENANT_TEST_PG_URL (docker-compose.test.yml postgres; `pnpm test:adapters` sets it).
 * Uses a throwaway database (dropped in afterAll) with the tables of ../schema.prisma.
 */
import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createTenant } from '@node-tenant/tenant-core';
import { PrismaClient } from '../../test/generated/index.js';
import { createPrismaStorage } from '../index.js';

const URL_ENV = process.env['TENANT_TEST_PG_URL'];
const pkgDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DB_NAME = `prisma_storage_${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;

const dbUrl = () => {
  const u = new URL(URL_ENV!);
  u.pathname = `/${DB_NAME}`;
  return u.toString();
};

let prisma: PrismaClient;
let storage: ReturnType<typeof createPrismaStorage>;

describe.skipIf(!URL_ENV)('createPrismaStorage on PostgreSQL', () => {
  beforeAll(() => {
    const r = spawnSync('npx', ['prisma', 'db', 'push', '--schema', 'test/schema.prisma', '--skip-generate'], {
      cwd: pkgDir,
      env: { ...process.env, PRISMA_PG_URL: dbUrl() },
      encoding: 'utf8',
      shell: process.platform === 'win32',
    });
    if (r.status !== 0) throw new Error(`prisma db push failed:\n${r.stdout}\n${r.stderr}`);
    prisma = new PrismaClient({ datasourceUrl: dbUrl() });
    storage = createPrismaStorage(prisma as any);
  }, 120_000);

  beforeEach(async () => {
    await prisma.auditLog.deleteMany();
    await prisma.resourceShare.deleteMany();
    await prisma.tenantRelationship.deleteMany();
    await prisma.tenantDomain.deleteMany();
    await prisma.tenant.deleteMany();
    await prisma.tenantOrganization.deleteMany();
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    const admin = new PrismaClient({ datasourceUrl: URL_ENV });
    await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${DB_NAME}" WITH (FORCE)`);
    await admin.$disconnect();
  });

  const newTenant = (slug: string, extra: Record<string, unknown> = {}) =>
    storage.createTenant({ name: slug.toUpperCase(), slug, strategy: 'tenantId', status: 'active', config: {}, ...extra });

  it('creates and reads tenants by id and slug', async () => {
    const t = await newTenant('acme', { config: { plan: 'pro' }, metadata: { a: 1 } });
    expect(t).toMatchObject({ name: 'ACME', slug: 'acme', strategy: 'tenantId', status: 'active', config: { plan: 'pro' }, metadata: { a: 1 } });
    expect(t.createdAt).toBeInstanceOf(Date);
    expect(await storage.getTenant(t.id)).toEqual(t);
    expect(await storage.getTenantBySlug('acme')).toEqual(t);
    expect(await storage.getTenant('nope')).toBeNull();
    expect(await storage.getTenantBySlug('nope')).toBeNull();
  });

  it('updates, lists with filter and deletes tenants', async () => {
    const a = await newTenant('acme');
    await newTenant('globex', { status: 'suspended' });
    const up = await storage.updateTenant(a.id, { name: 'Acme Corp', config: { x: 1 } });
    expect(up).toMatchObject({ name: 'Acme Corp', config: { x: 1 } });
    expect((await storage.listTenants()).map((t) => t.slug).sort()).toEqual(['acme', 'globex']);
    expect((await storage.listTenants({ status: 'suspended' })).map((t) => t.slug)).toEqual(['globex']);
    await storage.deleteTenant(a.id);
    expect(await storage.getTenant(a.id)).toBeNull();
  });

  it('stores organizations, domains, relationships and shares', async () => {
    const org = await storage.createOrganization({ name: 'Org', slug: 'org' });
    expect(await storage.getOrganization(org.id)).toMatchObject({ name: 'Org' });
    expect((await storage.updateOrganization(org.id, { name: 'Org 2' })).name).toBe('Org 2');
    expect(await storage.listOrganizations()).toHaveLength(1);

    const a = await newTenant('acme', { organizationId: org.id });
    const b = await newTenant('globex');
    const d = await storage.createDomain({ tenantId: a.id, domain: 'acme.com', isPrimary: true });
    expect(await storage.getDomainByHost('acme.com')).toMatchObject({ tenantId: a.id });
    await storage.deleteDomain(d.id);
    expect(await storage.getDomainByHost('acme.com')).toBeNull();

    const rel = await storage.createRelationship({ sourceTenantId: a.id, targetTenantId: b.id, type: 'partner' });
    expect(await storage.getRelationships(b.id)).toHaveLength(1);
    await storage.deleteRelationship(rel.id);
    expect(await storage.getRelationships(a.id)).toHaveLength(0);

    const share = await storage.createResourceShare({
      resourceType: 'doc', resourceId: '1', ownerTenantId: a.id, targetTenantId: b.id, permission: 'read',
    });
    expect(await storage.getResourceShares({ targetTenantId: b.id })).toHaveLength(1);
    expect(await storage.getResourceShares({ resourceType: 'other' })).toHaveLength(0);
    await storage.deleteResourceShare(share.id);
    expect(await storage.getResourceShares({})).toHaveLength(0);

    await storage.deleteTenant(a.id);
    await storage.deleteOrganization(org.id);
    expect(await storage.listOrganizations()).toHaveLength(0);
  });

  it('lists audit logs newest first with a limit', async () => {
    const t = await newTenant('acme');
    for (let i = 0; i < 3; i++) {
      await storage.createAuditLog({ tenantId: t.id, action: `a${i}` });
      await new Promise((r) => setTimeout(r, 5));
    }
    expect((await storage.listAuditLogs(t.id, 2)).map((l) => l.action)).toEqual(['a2', 'a1']);
  });

  it('works with createTenant() from tenant-core: add, get, duplicates, bad slug, delete', async () => {
    const tenancy = createTenant({ storage });
    const acme = await tenancy.addTenant({ name: 'Acme', slug: 'acme' });
    expect((await tenancy.getTenant('acme'))?.id).toBe(acme.id);
    await expect(tenancy.addTenant({ name: 'Acme', slug: 'acme' })).rejects.toThrow(/already exists/);
    await expect(tenancy.addTenant({ name: 'Bad', slug: "x'; drop" })).rejects.toThrow(/Invalid tenant slug/);
    expect(await storage.listTenants()).toHaveLength(1);
    await tenancy.deleteTenant('acme');
    expect(await storage.listTenants()).toHaveLength(0);
  });

  it('a tenant with domains, relationships, shares and audit logs can be deleted (audit logs are kept)', async () => {
    const t = await newTenant('acme');
    const other = await newTenant('globex');
    await storage.createDomain({ tenantId: t.id, domain: 'acme.com', isPrimary: true });
    await storage.createRelationship({ sourceTenantId: other.id, targetTenantId: t.id, type: 'partner' });
    await storage.createResourceShare({
      resourceType: 'doc', resourceId: '1', ownerTenantId: t.id, targetTenantId: other.id, permission: 'read',
    });
    await storage.createAuditLog({ tenantId: t.id, action: 'tenant.created' });
    await storage.deleteTenant(t.id);
    expect(await storage.getTenant(t.id)).toBeNull();
    expect(await storage.getDomainByHost('acme.com')).toBeNull();
    expect(await storage.getRelationships(other.id)).toHaveLength(0);
    expect(await storage.getResourceShares({ targetTenantId: other.id })).toHaveLength(0);
    expect((await storage.listAuditLogs(t.id)).map((l) => l.action)).toEqual(['tenant.created']); // history stays
  });

  it('two concurrent creates with the same slug: exactly one wins, with a clear error', async () => {
    const results = await Promise.allSettled([newTenant('wayne'), newTenant('wayne'), newTenant('wayne')]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    for (const r of results.filter((x) => x.status === 'rejected') as PromiseRejectedResult[]) {
      expect(String(r.reason?.message)).toMatch(/Tenant slug "wayne" already exists/);
    }
    expect(await storage.listTenants()).toHaveLength(1);
  });

  it('a duplicate domain becomes a clear error', async () => {
    const a = await newTenant('acme');
    const b = await newTenant('globex');
    await storage.createDomain({ tenantId: a.id, domain: 'shared.com', isPrimary: true });
    await expect(storage.createDomain({ tenantId: b.id, domain: 'shared.com', isPrimary: true })).rejects.toThrow(
      /Domain "shared.com" already exists/,
    );
  });

  it('resolves tenants through the middleware (subdomain + custom domain)', async () => {
    const tenancy = createTenant({ storage, resolver: 'subdomain' });
    const acme = await tenancy.addTenant({ name: 'Acme', slug: 'acme' });
    await storage.createDomain({ tenantId: acme.id, domain: 'acme-corp.com', isPrimary: true });
    const run = (host: string) =>
      new Promise<string | undefined>((resolve, reject) => {
        const req: any = { headers: { host }, url: '/' };
        const res: any = { statusCode: 200, setHeader() {}, end: () => resolve(`status ${res.statusCode}`) };
        tenancy.middleware()(req, res, (err?: unknown) => (err ? reject(err) : resolve(tenancy.current()?.slug)));
      });
    expect(await run('acme.localhost')).toBe('acme');
    const domainTenancy = createTenant({ storage, resolver: 'domain' });
    const viaDomain = await new Promise<string | undefined>((resolve, reject) => {
      const req: any = { headers: { host: 'acme-corp.com' }, url: '/' };
      const res: any = { statusCode: 200, setHeader() {}, end: () => resolve(`status ${res.statusCode}`) };
      domainTenancy.middleware()(req, res, (err?: unknown) => (err ? reject(err) : resolve(domainTenancy.current()?.slug)));
    });
    expect(viaDomain).toBe('acme');
  });
});
