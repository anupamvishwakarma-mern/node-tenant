// db.js — two Prisma clients
import { PrismaClient } from '@prisma/client';
import { createTenantIdClient } from '@node-tenant/tenant-prisma';

export const prisma = new PrismaClient();       // unfiltered: only for the tenant list
export const db = createTenantIdClient(prisma); // scoped: every query sees only the current tenant
