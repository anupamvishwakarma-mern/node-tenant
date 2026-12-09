// db.js — Prisma connection to PostgreSQL (DATABASE_URL in the .env file)
import { PrismaClient } from '@prisma/client';
import { createTenantIdClient } from '@node-tenant/tenant-prisma';

export const prisma = new PrismaClient();      // for the tenant list (tenant.js)
export const db = createTenantIdClient(prisma); // for app data — every query sees only the current tenant
