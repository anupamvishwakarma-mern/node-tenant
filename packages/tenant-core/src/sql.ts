/**
 * @node-tenant/tenant-core/sql — a dialect-neutral SQL engine.
 *
 * Every SQL database package (postgres, mysql, sqlserver) supplies a small `SqlDialect`
 * (its driver, quoting, placeholders, JSON operators, DDL). This engine turns it into a
 * complete TenantDBAdapter: tenant-list storage, the common data API, strategies and
 * migrations. No driver is imported here.
 */
import { guardStorage } from './guard.js';
import { randomUUID } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type {
  AuditLog, Organization, ResourceShare, StorageAdapter, Tenant, TenantContext, TenantDomain, TenantRelationship,
} from './types.js';
import type {
  AdapterCapabilities, TenantAdapterOptions, TenantCollection, TenantDataFilter, TenantDBAdapter, TenantDocument, TenantFindOptions,
} from './adapter.js';
// Runtime values through the package's own name (one copy of every class across entries).
import { assertCollectionName, scopeFilter, assertFieldName, assertFindOptions, assertValidTenantSlug } from '@node-tenant/tenant-core';

export type SqlTarget = { kind: 'main' } | { kind: 'schema'; name: string } | { kind: 'database'; name: string };
export type SqlRow = Record<string, unknown>;
export type SqlResult = { rows: SqlRow[]; affected: number };
export type SqlExec = (sql: string, params?: unknown[]) => Promise<SqlResult>;
export type SqlFragment = { sql: string; params: unknown[] };

export interface SqlDialect<TConnection = unknown> {
  readonly name: string;
  readonly displayName: string;
  readonly packageName: string;
  readonly capabilities: AdapterCapabilities;
  readonly unsupportedReason?: TenantDBAdapter['unsupportedReason'];

  /** Run one statement on a target (main database, a schema in it, or a tenant database). */
  query(target: SqlTarget, sql: string, params?: unknown[]): Promise<SqlResult>;
  /** Run `fn` in one transaction on one connection. */
  transaction<T>(target: SqlTarget, fn: (exec: SqlExec) => Promise<T>): Promise<T>;

  /** Quote an identifier (already validated). */
  qi(name: string): string;
  /** Fully qualified table name for a target. */
  table(target: SqlTarget, name: string): string;
  /** Placeholder for the i-th parameter (1-based). */
  param(i: number): string;
  /** SQL appended after ORDER BY to take at most `n` rows. */
  limit(n: number): string;
  /** Row lock for read-modify-write: a table hint (SQL Server) and/or a suffix (FOR UPDATE). */
  readonly forUpdate: { tableHint?: string; suffix?: string };
  /** How a JSON parameter is written in SQL (e.g. `$1::jsonb`). */
  jsonParam(p: string): string;
  /** Read a JSON column value into an object. */
  parseJson(value: unknown): Record<string, unknown>;
  /** Type-strict equality on a top-level JSON field (value is not null). */
  jsonEquals(field: string, value: string | number | boolean, next: () => string): SqlFragment;
  /** Field missing or JSON null. */
  jsonIsNull(field: string, next: () => string): SqlFragment;
  /** ORDER BY expression(s) for a JSON field. */
  jsonOrder(field: string, dir: 'ASC' | 'DESC', next: () => string): SqlFragment;

  /** Create the tenant-list tables if missing (idempotent). */
  /** `prefix` goes in front of the control table names (see prefixControlTables). */
  ensureControlTables(prefix?: string): Promise<void>;
  /** Create a data-API table (seq, id, tenant_id, data) if missing (idempotent). */
  ensureDataTable(target: SqlTarget, name: string): Promise<void>;
  /** Data-API tables in a target (for deleteData). */
  listDataTables(target: SqlTarget): Promise<string[]>;
  /** Create / drop a schema or database (name already validated). */
  createSchema(name: string, owner?: SqlOwner): Promise<void>;
  dropSchema(name: string, owner?: SqlOwner): Promise<void>;
  createDatabase(name: string, owner?: SqlOwner): Promise<void>;
  dropDatabase(name: string, owner?: SqlOwner): Promise<void>;
  /** Run one migration file's SQL so unqualified table names land in the target. */
  /**
   * Run one migration file. A dialect with transactional DDL also runs `record` in the same transaction
   * and returns true; otherwise the caller writes the record afterwards.
   */
  runMigration(target: SqlTarget, sqlText: string, record?: { sql: string; params: unknown[] }): Promise<boolean | void>;
  /** Create the `_tenant_migrations` table in the target if missing. */
  ensureMigrationsTable(target: SqlTarget): Promise<void>;
  /** A native connection for switchTo(). */
  connection(target: SqlTarget): Promise<TConnection>;
  isUniqueViolation(err: unknown): boolean;
  /** The table is missing: another server deleted this tenant and created it again. */
  isMissingTable?(err: unknown): boolean;
  /** Names of the main database and schema. A tenant must never use (or drop) them. */
  mainNames?(): Promise<{ database?: string; schema?: string }>;
  /** Run `fn` while no other server runs migrations for the same key. */
  migrationLock?<T>(key: string, fn: () => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

/** Tenant-list tables (shared by every SQL dialect). Never used as data-API collections. */
export const SQL_CONTROL_TABLES = [
  'tenants', 'tenant_organizations', 'tenant_domains', 'tenant_relationships', 'resource_shares', 'audit_logs',
  '_tenant_migrations',
] as const;

const NAME = /^[a-z0-9_]+$/;
/** Validate a schema / database name built from a slug (`^[a-z0-9_]+$`, max 63). */
export function assertSafeSqlName(name: string): string {
  if (!NAME.test(name) || name.length > 63) {
    throw new Error(`[tenant-sql] Unsafe name ${JSON.stringify(name)} (allowed: a-z, 0-9, _; max 63).`);
  }
  return name;
}

/** Databases and schemas that belong to the server. */
const SYSTEM_NAMES = new Set(['public', 'dbo', 'sys', 'guest', 'information_schema', 'performance_schema', 'mysql', 'master', 'model', 'msdb', 'tempdb', 'postgres', 'template0', 'template1']);

// ─── storage (tenant list) ───────────────────────────────────────────────────

const TENANT_COLS: Record<string, string> = {
  id: 'id', name: 'name', slug: 'slug', strategy: 'strategy', status: 'status',
  organizationId: 'organization_id', config: 'config', metadata: 'metadata', createdAt: 'created_at', updatedAt: 'updated_at',
};

function sqlStorage(d: SqlDialect, ready: () => Promise<void>, prefix: string): StorageAdapter {
  const main: SqlTarget = { kind: 'main' };
  const t = (name: string) => d.table(main, prefix + name);
  const p = (i: number) => d.param(i);
  const q = async (sql: string, params: unknown[] = []) => {
    await ready();
    return d.query(main, sql, params);
  };
  const json = (v: unknown) => (v === undefined || v === null ? null : JSON.stringify(v));

  const toTenant = (r: SqlRow): Tenant => ({
    id: String(r['id']),
    name: String(r['name']),
    slug: String(r['slug']),
    strategy: r['strategy'] as Tenant['strategy'],
    status: r['status'] as Tenant['status'],
    organizationId: (r['organization_id'] as string | null) ?? undefined,
    config: r['config'] == null ? {} : d.parseJson(r['config']),
    metadata: r['metadata'] == null ? undefined : d.parseJson(r['metadata']),
    createdAt: r['created_at'] as Date,
    updatedAt: r['updated_at'] as Date,
  });
  const toOrg = (r: SqlRow): Organization => ({
    id: String(r['id']), name: String(r['name']), slug: String(r['slug']),
    metadata: r['metadata'] == null ? undefined : d.parseJson(r['metadata']),
    createdAt: r['created_at'] as Date, updatedAt: r['updated_at'] as Date,
  });
  const toDomain = (r: SqlRow): TenantDomain => ({
    id: String(r['id']), tenantId: String(r['tenant_id']), domain: String(r['domain']),
    isPrimary: Boolean(r['is_primary']), createdAt: r['created_at'] as Date,
  });
  const toRel = (r: SqlRow): TenantRelationship => ({
    id: String(r['id']), sourceTenantId: String(r['source_tenant_id']), targetTenantId: String(r['target_tenant_id']),
    type: r['type'] as TenantRelationship['type'],
    metadata: r['metadata'] == null ? undefined : d.parseJson(r['metadata']), createdAt: r['created_at'] as Date,
  });
  const toShare = (r: SqlRow): ResourceShare => ({
    id: String(r['id']), resourceType: String(r['resource_type']), resourceId: String(r['resource_id']),
    ownerTenantId: String(r['owner_tenant_id']), targetTenantId: String(r['target_tenant_id']),
    permission: r['permission'] as ResourceShare['permission'],
    expiresAt: (r['expires_at'] as Date | null) ?? undefined,
    metadata: r['metadata'] == null ? undefined : d.parseJson(r['metadata']), createdAt: r['created_at'] as Date,
  });
  const toLog = (r: SqlRow): AuditLog => ({
    id: String(r['id']), tenantId: String(r['tenant_id']), action: String(r['action']),
    actorId: (r['actor_id'] as string | null) ?? undefined, resourceType: (r['resource_type'] as string | null) ?? undefined,
    resourceId: (r['resource_id'] as string | null) ?? undefined,
    metadata: r['metadata'] == null ? undefined : d.parseJson(r['metadata']), createdAt: r['created_at'] as Date,
  });

  const insert = async (table: string, row: Record<string, unknown>) => {
    const cols = Object.keys(row);
    await q(
      `INSERT INTO ${t(table)} (${cols.map((c) => d.qi(c)).join(', ')}) VALUES (${cols.map((_, i) => p(i + 1)).join(', ')})`,
      Object.values(row),
    );
  };
  const one = async (table: string, col: string, value: unknown) =>
    (await q(`SELECT * FROM ${t(table)} WHERE ${d.qi(col)} = ${p(1)}`, [value])).rows[0];

  const getTenant = async (id: string) => { const r = await one('tenants', 'id', id); return r ? toTenant(r) : null; };
  const getOrg = async (id: string) => { const r = await one('tenant_organizations', 'id', id); return r ? toOrg(r) : null; };

  return guardStorage<StorageAdapter>({
    async createTenant(data) {
      const now = new Date();
      const row = {
        id: randomUUID(), name: data.name, slug: data.slug, strategy: data.strategy, status: data.status,
        organization_id: data.organizationId ?? null, config: json(data.config ?? {}), metadata: json(data.metadata),
        created_at: now, updated_at: now,
      };
      try {
        await insert('tenants', row);
      } catch (err) {
        if (d.isUniqueViolation(err)) throw new Error(`[${d.packageName}] Tenant slug "${data.slug}" already exists`);
        throw err;
      }
      return (await getTenant(row.id))!;
    },
    getTenant,
    async getTenantBySlug(slug) { const r = await one('tenants', 'slug', slug); return r ? toTenant(r) : null; },
    async claimOrganization(tenantId, organizationId) {
      const col = d.qi('organization_id');
      const r = await q(
        `UPDATE ${t('tenants')} SET ${col} = ${p(1)}, ${d.qi('updated_at')} = ${p(2)} ` +
          `WHERE ${d.qi('id')} = ${p(3)} AND (${col} IS NULL OR ${col} = ${p(4)})`,
        [organizationId, new Date(), tenantId, organizationId],
      );
      return r.affected > 0;
    },
    async updateTenant(id, data) {
      const sets: string[] = [];
      const params: unknown[] = [];
      for (const [k, v] of Object.entries(data)) {
        const col = TENANT_COLS[k];
        if (!col || k === 'id' || k === 'createdAt' || k === 'updatedAt') continue;
        params.push(col === 'config' || col === 'metadata' ? json(v) : v);
        sets.push(`${d.qi(col)} = ${p(params.length)}`);
      }
      params.push(new Date());
      sets.push(`${d.qi('updated_at')} = ${p(params.length)}`);
      params.push(id);
      await q(`UPDATE ${t('tenants')} SET ${sets.join(', ')} WHERE ${d.qi('id')} = ${p(params.length)}`, params);
      const updated = await getTenant(id);
      if (!updated) throw new Error(`Tenant ${id} not found`);
      return updated;
    },
    async deleteTenant(id) {
      await ready();
      // Everything that points to the tenant goes with it, all or nothing. The audit log stays.
      await d.transaction(main, async (exec) => {
        await exec(`DELETE FROM ${t('tenant_domains')} WHERE ${d.qi('tenant_id')} = ${p(1)}`, [id]);
        await exec(`DELETE FROM ${t('resource_shares')} WHERE ${d.qi('owner_tenant_id')} = ${p(1)} OR ${d.qi('target_tenant_id')} = ${p(2)}`, [id, id]);
        await exec(`DELETE FROM ${t('tenant_relationships')} WHERE ${d.qi('source_tenant_id')} = ${p(1)} OR ${d.qi('target_tenant_id')} = ${p(2)}`, [id, id]);
        await exec(`DELETE FROM ${t('tenants')} WHERE ${d.qi('id')} = ${p(1)}`, [id]);
      });
    },
    async listTenants(filter) {
      const where: string[] = [];
      const params: unknown[] = [];
      for (const [k, v] of Object.entries(filter ?? {})) {
        const col = TENANT_COLS[k];
        if (!col || col === 'config' || col === 'metadata') continue;
        params.push(v);
        where.push(`${d.qi(col)} = ${p(params.length)}`);
      }
      const sql = `SELECT * FROM ${t('tenants')}${where.length ? ` WHERE ${where.join(' AND ')}` : ''} ORDER BY ${d.qi('created_at')}, ${d.qi('id')}`;
      return (await q(sql, params)).rows.map(toTenant);
    },

    async createOrganization(data) {
      const now = new Date();
      const row = { id: randomUUID(), name: data.name, slug: data.slug, metadata: json(data.metadata), created_at: now, updated_at: now };
      await insert('tenant_organizations', row);
      return (await getOrg(row.id))!;
    },
    getOrganization: getOrg,
    async updateOrganization(id, data) {
      const sets: string[] = [];
      const params: unknown[] = [];
      for (const [k, v] of Object.entries(data)) {
        if (k === 'name' || k === 'slug') { params.push(v); sets.push(`${d.qi(k)} = ${p(params.length)}`); }
        if (k === 'metadata') { params.push(json(v)); sets.push(`${d.qi('metadata')} = ${p(params.length)}`); }
      }
      params.push(new Date()); sets.push(`${d.qi('updated_at')} = ${p(params.length)}`);
      params.push(id);
      await q(`UPDATE ${t('tenant_organizations')} SET ${sets.join(', ')} WHERE ${d.qi('id')} = ${p(params.length)}`, params);
      return (await getOrg(id))!;
    },
    async deleteOrganization(id) { await q(`DELETE FROM ${t('tenant_organizations')} WHERE ${d.qi('id')} = ${p(1)}`, [id]); },
    async listOrganizations() { return (await q(`SELECT * FROM ${t('tenant_organizations')} ORDER BY ${d.qi('created_at')}`)).rows.map(toOrg); },

    async createDomain(data) {
      const row = { id: randomUUID(), tenant_id: data.tenantId, domain: data.domain.toLowerCase(), is_primary: data.isPrimary, created_at: new Date() };
      try {
        await insert('tenant_domains', row);
      } catch (err) {
        if (d.isUniqueViolation(err)) throw new Error(`[${d.packageName}] Domain "${data.domain}" already exists`);
        throw err;
      }
      return toDomain((await one('tenant_domains', 'id', row.id))!);
    },
    async getDomainByHost(host) { const r = await one('tenant_domains', 'domain', host.toLowerCase()); return r ? toDomain(r) : null; },
    async deleteDomain(id) { await q(`DELETE FROM ${t('tenant_domains')} WHERE ${d.qi('id')} = ${p(1)}`, [id]); },

    async createRelationship(data) {
      const row = { id: randomUUID(), source_tenant_id: data.sourceTenantId, target_tenant_id: data.targetTenantId, type: data.type, metadata: json(data.metadata), created_at: new Date() };
      await insert('tenant_relationships', row);
      return toRel((await one('tenant_relationships', 'id', row.id))!);
    },
    async getRelationships(tenantId) {
      return (await q(`SELECT * FROM ${t('tenant_relationships')} WHERE ${d.qi('source_tenant_id')} = ${p(1)} OR ${d.qi('target_tenant_id')} = ${p(2)}`, [tenantId, tenantId])).rows.map(toRel);
    },
    async deleteRelationship(id) { await q(`DELETE FROM ${t('tenant_relationships')} WHERE ${d.qi('id')} = ${p(1)}`, [id]); },

    async createResourceShare(data) {
      const row = {
        id: randomUUID() as string, resource_type: data.resourceType, resource_id: data.resourceId, owner_tenant_id: data.ownerTenantId,
        target_tenant_id: data.targetTenantId, permission: data.permission, expires_at: data.expiresAt ?? null,
        metadata: json(data.metadata), created_at: new Date(),
      };
      // One share per owner, target and resource: sharing again replaces it, so one unshare removes the access.
      const same = ['resource_type', 'resource_id', 'owner_tenant_id', 'target_tenant_id'] as const;
      const where = same.map((c, i) => `${d.qi(c)} = ${p(i + 1)}`).join(' AND ');
      const old = (await q(`SELECT ${d.qi('id')} FROM ${t('resource_shares')} WHERE ${where}`, same.map((c) => row[c]))).rows;
      for (const o of old) await q(`DELETE FROM ${t('resource_shares')} WHERE ${d.qi('id')} = ${p(1)}`, [o['id']]);
      if (old[0]) row.id = String(old[0]['id']);
      await insert('resource_shares', row);
      return toShare((await one('resource_shares', 'id', row.id))!);
    },
    async getResourceShares(f) {
      const where: string[] = [];
      const params: unknown[] = [];
      const add = (col: string, v?: string) => { if (v) { params.push(v); where.push(`${d.qi(col)} = ${p(params.length)}`); } };
      add('resource_type', f.resourceType); add('resource_id', f.resourceId);
      add('owner_tenant_id', f.ownerTenantId); add('target_tenant_id', f.targetTenantId);
      return (await q(`SELECT * FROM ${t('resource_shares')}${where.length ? ` WHERE ${where.join(' AND ')}` : ''}`, params)).rows.map(toShare);
    },
    async deleteResourceShare(id) {
      // Also removes duplicates made before 0.3.3, which would keep the access.
      const share = await one('resource_shares', 'id', id);
      if (!share) return;
      const same = ['resource_type', 'resource_id', 'owner_tenant_id', 'target_tenant_id'] as const;
      const where = same.map((c, i) => `${d.qi(c)} = ${p(i + 1)}`).join(' AND ');
      await q(`DELETE FROM ${t('resource_shares')} WHERE ${where}`, same.map((c) => share[c]));
    },

    async createAuditLog(data) {
      const row = {
        id: randomUUID(), tenant_id: data.tenantId, action: data.action, actor_id: data.actorId ?? null,
        resource_type: data.resourceType ?? null, resource_id: data.resourceId ?? null, metadata: json(data.metadata), created_at: new Date(),
      };
      await insert('audit_logs', row);
      return toLog((await one('audit_logs', 'id', row.id))!);
    },
    async listAuditLogs(tenantId, limit = 100) {
      const n = Math.max(0, Math.floor(limit));
      return (await q(`SELECT * FROM ${t('audit_logs')} WHERE ${d.qi('tenant_id')} = ${p(1)} ORDER BY ${d.qi('created_at')} DESC, ${d.qi('id')}${d.limit(n)}`, [tenantId])).rows.map(toLog);
    },
  });
}

/** Which tenant a schema / database is made or dropped for. */
export interface SqlOwner {
  tenantId: string;
  /** The tenant record already existed: an unmarked schema / database belongs to it. */
  existing?: boolean;
}

// ─── the adapter ─────────────────────────────────────────────────────────────

/** Options every SQL adapter takes, besides TenantAdapterOptions. */
export interface SqlTableOptions {
  /**
   * Put in front of every table this adapter makes (the tenant list and the `tenant.db()` tables), so they
   * don't collide with your own: `'nt_'` gives `nt_tenants`, `nt_users`. Set it before the first start:
   * changing it later hides the existing data. Default: none.
   */
  tablePrefix?: string;
}

/** Add the table prefix to the control tables (and their indexes) in a dialect's DDL. */
export function prefixControlTables(statements: string[], prefix = ''): string[] {
  const names = new RegExp(`(["\\x60\\['])(${Object.keys(CONTROL_COLUMNS).join('|')})(?=["\\x60\\]']|_tenant_idx|_lookup_idx)`, 'g');
  return prefix ? statements.map((s) => s.replace(names, `$1${prefix}$2`)) : statements;
}

/** The columns each control table must have. A table of the app with the same name lacks some. */
// _tenant_migrations is made by migrate(), without the prefix.
const CONTROL_COLUMNS: Record<Exclude<(typeof SQL_CONTROL_TABLES)[number], '_tenant_migrations'>, string[]> = {
  tenants: ['id', 'name', 'slug', 'strategy', 'status', 'organization_id', 'config', 'metadata', 'created_at', 'updated_at'],
  tenant_organizations: ['id', 'name', 'slug', 'metadata', 'created_at', 'updated_at'],
  tenant_domains: ['id', 'tenant_id', 'domain', 'is_primary', 'created_at'],
  tenant_relationships: ['id', 'source_tenant_id', 'target_tenant_id', 'type', 'metadata', 'created_at'],
  resource_shares: ['id', 'resource_type', 'resource_id', 'owner_tenant_id', 'target_tenant_id', 'permission', 'expires_at', 'metadata', 'created_at'],
  audit_logs: ['id', 'tenant_id', 'action', 'actor_id', 'resource_type', 'resource_id', 'metadata', 'created_at'],
};

/**
 * Create tables, then check their columns. "CREATE TABLE IF NOT EXISTS" silently keeps a table of the app
 * with the same name, and everything after it fails with "column does not exist".
 */
async function createAndCheck(
  d: SqlDialect,
  target: SqlTarget,
  create: () => Promise<void>,
  tables: Array<[string, string[]]>,
): Promise<void> {
  const check = async () => {
    for (const [name, columns] of tables) {
      try {
        await d.query(target, `SELECT ${columns.map((c) => d.qi(c)).join(', ')} FROM ${d.table(target, name)} WHERE 1 = 0`);
      } catch (err) {
        const message = (err as Error).message;
        if (!/column/i.test(message)) continue; // e.g. the table is not there: not a clash
        throw Object.assign(
          new Error(
            `[${d.packageName}] The table "${name}" already exists and is not node-tenant's (${message}). ` +
              'Rename your table, or set the tablePrefix option.',
          ),
          { code: 'TENANT_TABLE_CONFLICT' },
        );
      }
    }
  };
  try {
    await create();
  } catch (err) {
    await check(); // the clearer error, if a table of the app is the cause
    throw err;
  }
  await check();
}

/** Turn a dialect into a full TenantDBAdapter. */
export function createSqlAdapter<TConnection>(
  d: SqlDialect<TConnection>,
  options: Pick<TenantAdapterOptions, 'dbPrefix' | 'migrationsFolder'> & SqlTableOptions = {},
): TenantDBAdapter<Record<string, unknown>, TConnection> {
  const prefix = options.dbPrefix ?? 'tenant_';
  if (!/^[a-z0-9_]*$/.test(prefix)) throw new Error(`[${d.packageName}] Unsafe dbPrefix ${JSON.stringify(prefix)}`);

  const tables = options.tablePrefix ?? '';
  if (tables && !/^[a-z][a-z0-9_]{0,29}$/.test(tables)) {
    throw new Error(`[${d.packageName}] Unsafe tablePrefix ${JSON.stringify(tables)} (a-z, 0-9, _; start with a letter; max 30).`);
  }

  let controlReady: Promise<void> | undefined;
  const ready = () => {
    controlReady ??= createAndCheck(
      d,
      { kind: 'main' },
      () => d.ensureControlTables(tables),
      Object.entries(CONTROL_COLUMNS).map(([name, columns]): [string, string[]] => [tables + name, columns]),
    ).catch((err) => { controlReady = undefined; throw err; });
    return controlReady;
  };
  const storage = sqlStorage(d, ready, tables);
  const reserved = new Set<string>(SQL_CONTROL_TABLES);

  const targetFor = (t: Pick<TenantContext, 'strategy' | 'slug'>): SqlTarget => {
    if (t.strategy === 'tenantId') return { kind: 'main' };
    const name = assertSafeSqlName(`${prefix}${assertValidTenantSlug(t.slug)}`);
    return t.strategy === 'schema' ? { kind: 'schema', name } : { kind: 'database', name };
  };
  const tableKey = (target: SqlTarget, name: string) => `${target.kind}:${'name' in target ? target.name : ''}:${name}`;
  const ensured = new Map<string, Promise<void>>();
  const ensureTable = (target: SqlTarget, name: string) => {
    const key = tableKey(target, name);
    let pr = ensured.get(key);
    if (!pr) {
      pr = createAndCheck(d, target, () => d.ensureDataTable(target, name), [[name, ['seq', 'id', 'tenant_id', 'data']]])
        .catch((err) => { ensured.delete(key); throw err; });
      ensured.set(key, pr);
    }
    return pr;
  };
  /** With dbPrefix '', a slug could name the main database or one of the server's own. */
  const assertOwnName = async (target: SqlTarget) => {
    if (target.kind === 'main') return;
    const main = (await d.mainNames?.())?.[target.kind];
    if (main?.toLowerCase() === target.name || SYSTEM_NAMES.has(target.name) || target.name.startsWith('pg_')) {
      throw Object.assign(
        new Error(`[${d.packageName}] The ${target.kind} "${target.name}" is not a tenant's. Use another slug or dbPrefix.`),
        { code: 'TENANT_NAME_RESERVED' },
      );
    }
  };
  /** Tenants this process deleted: a request that is still running must not write any more. */
  const gone = new Set<string>();
  let migrating: Promise<unknown> = Promise.resolve();

  const forget = (target: SqlTarget) => {
    const head = tableKey(target, '');
    for (const k of [...ensured.keys()]) if (k.startsWith(head)) ensured.delete(k);
  };

  /** WHERE for the data API: tenant first, then the user's type-strict equality filter. */
  const whereFilled = (tenantId: string, filter: TenantDataFilter = {}) => {
    const params: unknown[] = [tenantId];
    const parts = [`${d.qi('tenant_id')} = ${d.param(1)}`];
    for (const [field, value] of Object.entries(filter)) {
      assertFieldName(field);
      if (field === 'id') {
        params.push(value === null ? '' : String(value));
        parts.push(`${d.qi('id')} = ${d.param(params.length)}`);
        continue;
      }
      const start = params.length;
      let allocated = 0;
      const next = () => { allocated++; return d.param(start + allocated); };
      const frag = value === null ? d.jsonIsNull(field, next) : d.jsonEquals(field, value, next);
      if (frag.params.length !== allocated) throw new Error(`[${d.packageName}] dialect placeholder mismatch`);
      params.push(...frag.params);
      parts.push(frag.sql);
    }
    return { sql: parts.join(' AND '), params };
  };

  const rowOut = <T extends object>(r: SqlRow) => ({ ...(d.parseJson(r['data']) as T), id: String(r['id']) }) as TenantDocument<T>;
  const cleanDoc = (doc: Record<string, unknown>) => {
    const { id: _id, ...rest } = doc;
    void _id;
    for (const k of Object.keys(rest)) assertFieldName(k);
    return rest;
  };

  const adapter: TenantDBAdapter<Record<string, unknown>, TConnection> = {
    name: d.name,
    displayName: d.displayName,
    packageName: d.packageName,
    capabilities: d.capabilities,
    unsupportedReason: d.unsupportedReason,
    storage,

    scope: (query, tenantId) => scopeFilter(query, 'tenant_id', tenantId),
    async switchTo(tenant) {
      return d.connection(targetFor(tenant));
    },
    async provision(tenant, opts) {
      const target = targetFor(tenant);
      await assertOwnName(target);
      const owner: SqlOwner = { tenantId: tenant.id, existing: opts?.existing };
      if (target.kind === 'schema') await d.createSchema(target.name, owner);
      if (target.kind === 'database') await d.createDatabase(target.name, owner);
      gone.delete(tenant.id);
    },
    async deprovision(tenant) {
      const target = targetFor(tenant);
      if (target.kind === 'main') return;
      await assertOwnName(target);
      gone.add(tenant.id);
      forget(target);
      if (target.kind === 'schema') await d.dropSchema(target.name, { tenantId: tenant.id });
      if (target.kind === 'database') await d.dropDatabase(target.name, { tenantId: tenant.id });
      forget(target); // a request may have filled it again during the drop
    },

    collection<T extends object>(name: string, getContext: () => TenantContext): TenantCollection<T> {
      assertCollectionName(name);
      assertCollectionName(tables + name); // together they must still be a valid table name
      if (reserved.has(name)) throw new Error(`[${d.packageName}] "${name}" is reserved for the tenant list.`);
      const prep = async () => {
        const ctx = getContext();
        if (gone.has(ctx.id)) throw new Error(`[${d.packageName}] Tenant "${ctx.slug}" was deleted.`);
        const target = targetFor(ctx);
        await ready();
        await ensureTable(target, tables + name);
        return { ctx, target, table: d.table(target, tables + name) };
      };
      type Prepared = Awaited<ReturnType<typeof prep>>;
      const run = async <R>(fn: (p: Prepared) => Promise<R>): Promise<R> => {
        const p = await prep();
        try {
          return await fn(p);
        } catch (err) {
          if (!d.isMissingTable?.(err)) throw err;
          ensured.delete(tableKey(p.target, tables + name)); // create the table again, then try once more
          return fn(await prep());
        }
      };
      const selectSql = (table: string, w: { sql: string; params: unknown[] }, opts: TenantFindOptions = {}) => {
        const params = [...w.params];
        const order: string[] = [];
        const unknown = Object.keys(opts).filter((k) => k !== 'sort' && k !== 'limit');
        if (unknown.length) throw new Error(`[${d.packageName}] find() does not support ${unknown.join(', ')}.`);
        assertFindOptions(opts);
        const sorts = Object.entries(opts.sort ?? {});
        if (sorts.length > 1) throw new Error(`[${d.packageName}] find() sorts by one field only.`);
        const sortEntry = sorts[0];
        if (sortEntry) {
          const [field, dir] = sortEntry;
          assertFieldName(field);
          let n = params.length;
          const frag = d.jsonOrder(field, dir === -1 ? 'DESC' : 'ASC', () => d.param(++n));
          params.push(...frag.params);
          order.push(frag.sql);
        }
        order.push(`${d.qi('seq')} ASC`);
        const lim = opts.limit !== undefined ? d.limit(Math.max(0, Math.floor(opts.limit))) : '';
        return { sql: `SELECT ${d.qi('id')}, ${d.qi('data')} FROM ${table} WHERE ${w.sql} ORDER BY ${order.join(', ')}${lim}`, params };
      };

      return {
        async insert(doc) {
          return run(async ({ ctx, target, table }) => {
            const data = cleanDoc(doc as Record<string, unknown>);
            const id = randomUUID();
            await d.query(
              target,
              `INSERT INTO ${table} (${d.qi('id')}, ${d.qi('tenant_id')}, ${d.qi('data')}) VALUES (${d.param(1)}, ${d.param(2)}, ${d.jsonParam(d.param(3))})`,
              [id, ctx.id, JSON.stringify(data)],
            );
            return { ...(data as T), id } as TenantDocument<T>;
          });
        },
        async find(filter, opts) {
          return run(async ({ ctx, target, table }) => {
            const s = selectSql(table, whereFilled(ctx.id, filter), opts);
            return (await d.query(target, s.sql, s.params)).rows.map((r) => rowOut<T>(r));
          });
        },
        async findOne(filter) {
          return run(async ({ ctx, target, table }) => {
            const s = selectSql(table, whereFilled(ctx.id, filter), { limit: 1 });
            const r = (await d.query(target, s.sql, s.params)).rows[0];
            return r ? rowOut<T>(r) : null;
          });
        },
        async update(filter, patch) {
          return run(async ({ ctx, target, table }) => {
            const p = cleanDoc(patch as Record<string, unknown>);
            const w = whereFilled(ctx.id, filter);
            return d.transaction(target, async (exec) => {
              const hint = d.forUpdate.tableHint ? ` ${d.forUpdate.tableHint}` : '';
              const suffix = d.forUpdate.suffix ? ` ${d.forUpdate.suffix}` : '';
              const rows = (await exec(`SELECT ${d.qi('id')}, ${d.qi('data')} FROM ${table}${hint} WHERE ${w.sql}${suffix}`, w.params)).rows;
              for (const r of rows) {
                const merged = { ...d.parseJson(r['data']), ...p };
                await exec(
                  `UPDATE ${table} SET ${d.qi('data')} = ${d.jsonParam(d.param(1))} WHERE ${d.qi('id')} = ${d.param(2)} AND ${d.qi('tenant_id')} = ${d.param(3)}`,
                  [JSON.stringify(merged), r['id'], ctx.id],
                );
              }
              return rows.length;
            });
          });
        },
        async delete(filter) {
          // delete(undefined) is usually a forgotten variable, not "delete everything". Pass {} for that.
          if (!filter || typeof filter !== 'object') throw new Error(`[${d.packageName}] delete() needs a filter. Use delete({}) to delete all.`);
          return run(async ({ ctx, target, table }) => {
            const w = whereFilled(ctx.id, filter);
            return (await d.query(target, `DELETE FROM ${table} WHERE ${w.sql}`, w.params)).affected;
          });
        },
        async count(filter) {
          return run(async ({ ctx, target, table }) => {
            const w = whereFilled(ctx.id, filter);
            const r = (await d.query(target, `SELECT COUNT(*) AS ${d.qi('n')} FROM ${table} WHERE ${w.sql}`, w.params)).rows[0];
            return Number(r?.['n'] ?? 0);
          });
        },
      };
    },

    async deleteTenantData(tenant) {
      if (tenant.strategy !== 'tenantId') return 0; // schema / database: deprovision drops everything
      await ready();
      const main: SqlTarget = { kind: 'main' };
      let total = 0;
      for (const name of await d.listDataTables(main)) {
        if (!name.startsWith(tables) || reserved.has(name.slice(tables.length))) continue;
        total += (await d.query(main, `DELETE FROM ${d.table(main, name)} WHERE ${d.qi('tenant_id')} = ${d.param(1)}`, [tenant.id])).affected;
      }
      return total;
    },

    async migrate(tenant, folder) {
      const dir = folder ?? options.migrationsFolder;
      if (!dir) throw new Error(`[${d.packageName}] migrate() needs a folder: migrationsFolder in the adapter options, or migrate(tenant, folder).`);
      const target = targetFor(tenant);
      const work = async () => {
        await d.ensureMigrationsTable(target);
        const files = (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort();
        const doneRows = (await d.query(target, `SELECT ${d.qi('name')} FROM ${d.table(target, '_tenant_migrations')}`)).rows;
        const done = new Set(doneRows.map((r) => String(r['name'])));
        for (const file of files) {
          if (done.has(file)) continue;
          const record = {
            sql: `INSERT INTO ${d.table(target, '_tenant_migrations')} (${d.qi('name')}, ${d.qi('applied_at')}) VALUES (${d.param(1)}, ${d.param(2)})`,
            params: [file, new Date()],
          };
          const recorded = await d.runMigration(target, await readFile(join(dir, file), 'utf8'), record);
          if (!recorded) await d.query(target, record.sql, record.params);
        }
      };
      // One at a time: here, and between servers. Otherwise two of them run the same file twice.
      const key = tableKey(target, 'migrations');
      const result = migrating.then(() => (d.migrationLock ? d.migrationLock(key, work) : work()));
      migrating = result.catch(() => undefined);
      await result;
    },
    async migrateAll(folder) {
      const tenants = await storage.listTenants();
      let sharedDone = false;
      for (const t of tenants) {
        if (t.strategy === 'tenantId') {
          if (sharedDone) continue; // the shared database only needs one run
          sharedDone = true;
        }
        await adapter.migrate(t, folder);
      }
    },

    async close() {
      await d.close();
    },
  };
  return adapter;
}
