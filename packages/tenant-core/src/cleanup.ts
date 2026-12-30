import type { Tenant } from './types.js';

/**
 * Deletes one tenant's data. Runs INSIDE that tenant's context, so scoped
 * queries (e.g. a Mongoose model with tenantIdPlugin) only touch that tenant.
 * Return the number of deleted documents/rows if known.
 */
export type TenantDataCleaner = (tenant: Tenant) => Promise<number | void> | number | void;

// On globalThis, so a cleaner registered through require() also runs for code that used import.
const shared = globalThis as { [key: symbol]: unknown };
const KEY = Symbol.for('node-tenant.cleaners');
const cleaners = (shared[KEY] ??= new Set<TenantDataCleaner>()) as Set<TenantDataCleaner>;

/**
 * Register a cleaner used by `deleteTenant(id, { deleteData: true })`.
 * ORM adapters call this (tenant-mongoose does it for every model using tenantIdPlugin).
 * Returns a function that unregisters it.
 */
export function registerTenantDataCleaner(cleaner: TenantDataCleaner): () => void {
  cleaners.add(cleaner);
  return () => {
    cleaners.delete(cleaner);
  };
}

/** The registered cleaners (in registration order). */
export function getTenantDataCleaners(): TenantDataCleaner[] {
  return [...cleaners];
}
