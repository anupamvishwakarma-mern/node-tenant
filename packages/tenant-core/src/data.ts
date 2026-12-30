import type { TenantDataFilter } from './adapter.js';

// Shared data-API rules used by every adapter (names, filters, sorting).

const FIELD = /^[A-Za-z_][A-Za-z0-9_]*$/;
const COLLECTION = /^[a-z][a-z0-9_]{0,62}$/;

/** Validate a collection name (becomes a table name in SQL adapters). */
export function assertCollectionName(name: string): string {
  if (!COLLECTION.test(name)) {
    throw new Error(`[tenant] Invalid collection name ${JSON.stringify(name)} (allowed: a-z, 0-9, _; start with a letter; max 63).`);
  }
  return name;
}

/** Validate field names used in filters / sort / documents. */
export function assertFieldName(name: string): string {
  if (name === 'id') return name;
  if (name === 'tenantId') {
    throw new Error('[tenant] "tenantId" is reserved — the adapter sets it for you.');
  }
  if (!FIELD.test(name) || name === '__proto__') {
    throw new Error(`[tenant] Invalid field name ${JSON.stringify(name)} (letters, digits, _).`);
  }
  return name;
}

/**
 * Add the tenant to a native filter: the `scope()` of an adapter.
 * Throws when the filter already asks for another tenant. Replacing that value would run the query,
 * for example a delete, on the current tenant's rows.
 */
export function scopeFilter<Q extends object>(query: Q, field: string, tenantId: string): Q {
  const given = (query as Record<string, unknown>)[field];
  if (given !== undefined && (given === null || String(given) !== tenantId)) {
    throw new Error(`[tenant] scope(): the filter has another ${field} than "${tenantId}". Remove ${field} from the filter.`);
  }
  return { ...query, [field]: tenantId };
}

/** Does `doc` match an equality filter? Type-strict; `null` matches missing or null, `undefined` matches nothing. */
export function matchesFilter(doc: Record<string, unknown>, filter: TenantDataFilter = {}): boolean {
  return Object.entries(filter).every(([k, v]) => {
    assertFieldName(k);
    if (v === undefined) return false; // a missing variable must not select rows
    const actual = doc[k];
    if (v === null) return actual === null || actual === undefined;
    return actual === v;
  });
}

/** `sort` takes 1 or -1 and `limit` a number from 0, the same on every adapter. */
export function assertFindOptions(opts: { sort?: Record<string, unknown>; limit?: unknown } = {}): void {
  for (const [field, dir] of Object.entries(opts.sort ?? {})) {
    if (dir !== 1 && dir !== -1) throw new Error(`[tenant] sort "${field}" must be 1 or -1, got ${JSON.stringify(dir)}.`);
  }
  const { limit } = opts;
  if (limit !== undefined && !(typeof limit === 'number' && Number.isFinite(limit) && limit >= 0)) {
    throw new Error(`[tenant] limit must be a number from 0, got ${String(limit)}.`);
  }
}

/** Compare for sorting: numbers numerically, strings by code point. */
export function compareValues(a: unknown, b: unknown): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  const sa = String(a ?? '');
  const sb = String(b ?? '');
  return sa < sb ? -1 : sa > sb ? 1 : 0;
}

