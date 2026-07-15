import { PrismaClient } from '@prisma/client';
import { TenantManager } from '@node-tenant/tenant-core';
import { createPrismaStorage } from '@node-tenant/tenant-storage-prisma';

declare global {
  // eslint-disable-next-line no-var
  var __tenantManager: TenantManager | undefined;
}

function createManager() {
  const prisma = new PrismaClient();
  const storage = createPrismaStorage(prisma);
  return new TenantManager({ storage });
}

export const manager: TenantManager =
  global.__tenantManager ?? (global.__tenantManager = createManager());
