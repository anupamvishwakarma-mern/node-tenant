// report.js — your own SQL for one tenant
import { tenant, adapter } from './tenant.js';

const initech = await tenant.getTenant('initech');
const pool = await adapter.switchTo(initech); // pg Pool, search_path = tenant_initech
const { rows } = await pool.query('SELECT * FROM invoices WHERE amount > $1', [100]);
console.log(rows);
await tenant.close();
