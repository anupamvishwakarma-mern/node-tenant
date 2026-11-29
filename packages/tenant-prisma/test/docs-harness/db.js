// Docs harness: same shape as examples/express-prisma-postgres/db.js, but on the SQLite test client.
import { PrismaClient } from '../generated/index.js';
import { createTenantIdClient } from '@node-tenant/tenant-prisma';

export const prisma = new PrismaClient();
export const db = createTenantIdClient(prisma);
