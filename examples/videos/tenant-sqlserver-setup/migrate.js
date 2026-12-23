// migrate.js — run new .sql migrations for a tenant
import { tenant } from './tenant.js';

const initech = await tenant.ensureTenant({ name: 'Initech', slug: 'initech' });
await tenant.migrate('initech'); // running it again runs only new files
console.log('migrated', initech.slug, initech.strategy);
await tenant.close();
