import { Command } from 'commander';
import chalk from 'chalk';
import ora from 'ora';
import { table } from 'table';
// @ts-expect-error inquirer v9 ESM types
import inquirer from 'inquirer';
import { loadConfig } from '../loader.js';

export function registerTenantCommands(program: Command): void {
  const tenant = program.command('tenant').description('Manage tenants');

  // ── list ──────────────────────────────────────────────────────────────────
  tenant
    .command('list')
    .description('List all tenants')
    .option('--status <status>', 'Filter by status')
    .action(async (opts) => {
      const { manager } = await loadConfig();
      const tenants = await manager.listTenants(
        opts.status ? { status: opts.status } : undefined,
      );

      if (tenants.length === 0) {
        console.log(chalk.yellow('No tenants found.'));
        return;
      }

      const rows = [
        ['ID', 'Slug', 'Name', 'Strategy', 'Status', 'Org ID'].map((h) => chalk.bold(h)),
        ...tenants.map((t) => [
          t.id,
          t.slug,
          t.name,
          t.strategy,
          colorStatus(t.status),
          t.organizationId ?? '-',
        ]),
      ];
      console.log(table(rows));
    });

  // ── create ────────────────────────────────────────────────────────────────
  tenant
    .command('create')
    .description('Create a new tenant')
    .requiredOption('--name <name>', 'Tenant name')
    .requiredOption('--slug <slug>', 'Tenant slug (unique identifier)')
    .option('--strategy <strategy>', 'tenantId | schema | database', 'tenantId')
    .option('--org <orgId>', 'Organization ID')
    .action(async (opts) => {
      const spinner = ora('Creating tenant...').start();
      try {
        const { manager } = await loadConfig();
        const t = await manager.createTenant({
          name: opts.name,
          slug: opts.slug,
          strategy: opts.strategy,
          status: 'active',
          organizationId: opts.org,
          config: {},
        });
        spinner.succeed(chalk.green(`Tenant created: ${t.id}`));
        printTenant(t as unknown as Record<string, unknown>);
      } catch (err: unknown) {
        spinner.fail(chalk.red(String(err)));
        process.exit(1);
      }
    });

  // ── update ────────────────────────────────────────────────────────────────
  tenant
    .command('update <id>')
    .description('Update a tenant')
    .option('--name <name>')
    .option('--status <status>')
    .action(async (id, opts) => {
      const spinner = ora('Updating tenant...').start();
      try {
        const { manager } = await loadConfig();
        const data: Record<string, string> = {};
        if (opts.name) data['name'] = opts.name;
        if (opts.status) data['status'] = opts.status;
        const t = await manager.updateTenant(id, data);
        spinner.succeed(chalk.green('Tenant updated'));
        printTenant(t as unknown as Record<string, unknown>);
      } catch (err: unknown) {
        spinner.fail(chalk.red(String(err)));
        process.exit(1);
      }
    });

  // ── delete ────────────────────────────────────────────────────────────────
  tenant
    .command('delete <id>')
    .description('Delete a tenant')
    .option('--confirm', 'Skip confirmation prompt')
    .action(async (id, opts) => {
      if (!opts.confirm) {
        const { confirmed } = await inquirer.prompt([{
          type: 'confirm',
          name: 'confirmed',
          message: chalk.red(`Delete tenant "${id}"? This cannot be undone.`),
          default: false,
        }]);
        if (!confirmed) { console.log('Aborted.'); return; }
      }

      const spinner = ora('Deleting tenant...').start();
      try {
        const { manager } = await loadConfig();
        await manager.deleteTenant(id);
        spinner.succeed(chalk.green(`Tenant ${id} deleted`));
      } catch (err: unknown) {
        spinner.fail(chalk.red(String(err)));
        process.exit(1);
      }
    });

  // ── migrate ───────────────────────────────────────────────────────────────
  tenant
    .command('migrate <id>')
    .description('Run migrations for a specific tenant')
    .option('--path <path>', 'Migration directory path')
    .action(async (id, opts) => {
      const spinner = ora(`Migrating tenant ${id}...`).start();
      try {
        const { manager } = await loadConfig();
        await manager.migrateTenant(id, opts.path);
        spinner.succeed(chalk.green(`Tenant ${id} migrated`));
      } catch (err: unknown) {
        spinner.fail(chalk.red(String(err)));
        process.exit(1);
      }
    });

  // ── migrate-all ───────────────────────────────────────────────────────────
  tenant
    .command('migrate-all')
    .description('Run migrations for all tenants')
    .option('--path <path>', 'Migration directory path')
    .action(async (opts) => {
      const spinner = ora('Migrating all tenants...').start();
      try {
        const { manager } = await loadConfig();
        await manager.migrateAll(opts.path);
        spinner.succeed(chalk.green('All tenants migrated'));
      } catch (err: unknown) {
        spinner.fail(chalk.red(String(err)));
        process.exit(1);
      }
    });

  // ── seed ──────────────────────────────────────────────────────────────────
  tenant
    .command('seed <id>')
    .description('Seed a tenant database')
    .action(async (id) => {
      const spinner = ora(`Seeding tenant ${id}...`).start();
      try {
        const { manager } = await loadConfig();
        await manager.seedTenant(id);
        spinner.succeed(chalk.green(`Tenant ${id} seeded`));
      } catch (err: unknown) {
        spinner.fail(chalk.red(String(err)));
        process.exit(1);
      }
    });

  // ── relationships ─────────────────────────────────────────────────────────
  tenant
    .command('relationships <tenantId>')
    .description('List relationships for a tenant')
    .action(async (tenantId) => {
      const { manager } = await loadConfig();
      const rels = await manager.getRelationships(tenantId);
      if (rels.length === 0) { console.log(chalk.yellow('No relationships found.')); return; }
      const rows = [
        ['ID', 'Source', 'Target', 'Type'].map((h) => chalk.bold(h)),
        ...rels.map((r) => [r.id, r.sourceTenantId, r.targetTenantId, r.type]),
      ];
      console.log(table(rows));
    });

  // ── share ─────────────────────────────────────────────────────────────────
  tenant
    .command('share')
    .description('Share a resource with another tenant')
    .requiredOption('--resource-type <type>', 'Resource type (e.g. "candidate")')
    .requiredOption('--resource-id <id>', 'Resource ID')
    .requiredOption('--owner <tenantId>', 'Owner tenant ID')
    .requiredOption('--target <tenantId>', 'Target tenant ID')
    .option('--permission <perm>', 'read | write | admin | owner', 'read')
    .action(async (opts) => {
      const spinner = ora('Sharing resource...').start();
      try {
        const { manager } = await loadConfig();
        const share = await manager.shareResource({
          resourceType: opts.resourceType,
          resourceId: opts.resourceId,
          ownerTenantId: opts.owner,
          targetTenantId: opts.target,
          permission: opts.permission,
        });
        spinner.succeed(chalk.green(`Resource shared: ${share.id}`));
      } catch (err: unknown) {
        spinner.fail(chalk.red(String(err)));
        process.exit(1);
      }
    });
}

function colorStatus(status: string): string {
  if (status === 'active') return chalk.green(status);
  if (status === 'suspended') return chalk.yellow(status);
  return chalk.red(status);
}

function printTenant(t: Record<string, unknown>): void {
  console.log(table([
    [chalk.bold('Field'), chalk.bold('Value')],
    ['ID', String(t['id'])],
    ['Name', String(t['name'])],
    ['Slug', String(t['slug'])],
    ['Strategy', String(t['strategy'])],
    ['Status', colorStatus(String(t['status']))],
    ['Org ID', String(t['organizationId'] ?? '-')],
  ]));
}
