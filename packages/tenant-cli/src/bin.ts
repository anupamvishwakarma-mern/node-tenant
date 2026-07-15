import { Command } from 'commander';
import { createRequire } from 'node:module';
import { registerTenantCommands } from './commands/tenant.js';

const require = createRequire(import.meta.url);
const pkg = require('../package.json') as { version: string };

const program = new Command();

program
  .name('tenant')
  .description('@node-tenant/tenant CLI — Enterprise multi-tenant platform')
  .version(pkg.version);

registerTenantCommands(program);

program.parseAsync(process.argv).catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
