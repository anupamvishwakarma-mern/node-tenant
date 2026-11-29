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
  if (!FIELD.test(name)) {
    throw new Error(`[tenant] Invalid field name ${JSON.stringify(name)} (letters, digits, _).`);
  }
  return name;
}

/** Does `doc` match an equality filter? Type-strict; `null` matches missing or null. */
export function matchesFilter(doc: Record<string, unknown>, filter: TenantDataFilter = {}): boolean {
  return Object.entries(filter).every(([k, v]) => {
    assertFieldName(k);
    const actual = doc[k];
    if (v === null) return actual === null || actual === undefined;
    return actual === v;
  });
}

/** Compare for sorting: numbers numerically, strings by code point. */
export function compareValues(a: unknown, b: unknown): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  const sa = String(a ?? '');
  const sb = String(b ?? '');
  return sa < sb ? -1 : sa > sb ? 1 : 0;
}

