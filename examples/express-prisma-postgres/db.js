// db.js — PostgreSQL se Prisma ka connection (DATABASE_URL .env file me)
import { PrismaClient } from '@prisma/client';
import { createTenantIdClient } from '@node-tenant/tenant-prisma';

export const prisma = new PrismaClient();      // tenant list ke liye (tenant.js)
export const db = createTenantIdClient(prisma); // app data ke liye — har query sirf current tenant ki
