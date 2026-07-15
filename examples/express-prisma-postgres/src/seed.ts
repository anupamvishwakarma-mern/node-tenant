/**
 * Seed script: creates two organizations and sample tenants.
 * Run: pnpm tsx src/seed.ts
 */
import { PrismaClient } from '@prisma/client';
import { TenantManager } from '@node-tenant/tenant-core';
import { createPrismaStorage } from '@node-tenant/tenant-storage-prisma';
import { OrganizationManager } from '@node-tenant/tenant-organizations';

async function main() {
  const prisma = new PrismaClient();
  const storage = createPrismaStorage(prisma);
  const manager = new TenantManager({ storage });
  const orgManager = new OrganizationManager(manager);

  // Create HiringGo org with India & USA tenants
  const { organization: hiringgo } = await orgManager.createWithTenant({
    orgName: 'HiringGo',
    orgSlug: 'hiringgo',
    tenantName: 'HiringGo India',
    tenantSlug: 'hiringgo-india',
    strategy: 'tenantId',
  });

  await manager.createTenant({
    name: 'HiringGo USA',
    slug: 'hiringgo-usa',
    organizationId: hiringgo.id,
    strategy: 'tenantId',
    status: 'active',
    config: {},
  });

  // Create Goognu tenant
  const goognu = await manager.createTenant({
    name: 'Goognu',
    slug: 'goognu',
    strategy: 'tenantId',
    status: 'active',
    config: {},
  });

  // Create a partnership relationship
  const hiringgoIndia = await manager.getTenantBySlug('hiringgo-india');
  if (hiringgoIndia) {
    await manager.createRelationship(hiringgoIndia.id, goognu.id, 'partner', {
      notes: 'Joint recruitment pipeline',
    });
  }

  // Share a candidate resource
  if (hiringgoIndia) {
    await manager.shareResource({
      resourceType: 'candidate',
      resourceId: 'candidate-john-doe',
      ownerTenantId: hiringgoIndia.id,
      targetTenantId: goognu.id,
      permission: 'read',
    });
    console.log('Shared candidate-john-doe from hiringgo-india → goognu (read)');
  }

  console.log('Seed complete. Tenants created:');
  const all = await manager.listTenants();
  all.forEach((t) => console.log(`  - ${t.slug} [${t.strategy}]`));

  await prisma.$disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
