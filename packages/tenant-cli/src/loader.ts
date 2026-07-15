import { resolve, join } from 'node:path';
import { existsSync } from 'node:fs';
import type { TenantManager } from '@node-tenant/tenant-core';

export interface TenantConfig {
  manager: TenantManager;
}

/**
 * Load tenant.config.ts / tenant.config.js from the working directory.
 * The config file must export a `manager` property.
 */
export async function loadConfig(cwd = process.cwd()): Promise<TenantConfig> {
  const candidates = [
    join(cwd, 'tenant.config.ts'),
    join(cwd, 'tenant.config.js'),
    join(cwd, 'tenant.config.mjs'),
  ];

  const configPath = candidates.find(existsSync);
  if (!configPath) {
    throw new Error(
      'No tenant.config.ts found. Create one that exports a TenantManager as `manager`.',
    );
  }

  // Use tsx or native import
  const mod = await import(resolve(configPath)).catch(() => {
    throw new Error(`Failed to load config from ${configPath}`);
  });

  const config = (mod.default ?? mod) as TenantConfig;
  if (!config.manager) {
    throw new Error(
      `${configPath} must export a TenantManager as "manager" (or default.manager)`,
    );
  }

  return config;
}
