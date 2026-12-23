// checks.js — try to break the isolation, on purpose
import { prisma, db } from './db.js';
import { tenant } from './tenant.js';

// 1) While we are Acme, write a user into Globex
await tenant.runAsTenant('acme', async () => {
  const globex = await tenant.getTenant('globex');
  try {
    await db.user.create({ data: { name: 'Fake', email: 'x@x.com', tenantId: globex.id } });
  } catch (err) { console.log(err.message.slice(0, 42)); }
});

// 2) Globex knows Rahul's id — can it read him?
const rahul = await prisma.user.findFirst({ where: { name: 'Rahul' } });
await tenant.runAsTenant('globex', async () => {
  console.log(await db.user.findUnique({ where: { id: rahul.id } }));
});
await prisma.$disconnect();
