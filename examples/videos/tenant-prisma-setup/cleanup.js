// cleanup.js — delete a tenant together with its data
import { prisma } from './db.js';
import { tenant } from './tenant.js';

const result = await tenant.deleteTenant('acme', { deleteData: true });
console.log(result.deletedDocuments); // rows deleted (users, …)
await prisma.$disconnect();
