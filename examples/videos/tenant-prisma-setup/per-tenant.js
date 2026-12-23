// per-tenant.js — schema or database strategy: one client per tenant
import { PrismaClient } from '@prisma/client';
import { useTenantPrisma } from '@node-tenant/tenant-prisma';

const prisma = new PrismaClient();
const options = {
  // key = schema name ("acme") or tenant slug — checked before use
  getClient: (key) => new PrismaClient({ datasourceUrl: `${process.env.DATABASE_URL}?schema=${key}` }),
};

app.get('/users', async (req, res) => {
  const tenantDb = useTenantPrisma(prisma, options); // this tenant's own client (cached)
  res.json(await tenantDb.user.findMany());
});
