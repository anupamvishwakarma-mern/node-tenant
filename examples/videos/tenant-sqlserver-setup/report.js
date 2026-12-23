// report.js — your own SQL for one tenant
import { tenant, adapter } from './tenant.js';

const initech = await tenant.getTenant('initech');
const pool = await adapter.switchTo(initech); // mssql pool on the main database
const result = await pool.request()
  .input('min', 100)
  .query('SELECT * FROM [tenant_initech].[invoices] WHERE amount > @min');
console.log(result.recordset);
await tenant.close();
