/**
 * @node-tenant/tenant-core/testing
 *
 * - createMemoryAdapter(): a complete in-memory TenantDBAdapter (reference implementation;
 *   also handy for your own unit tests).
 * - defineAdapterContractTests(): the SHARED contract suite every database adapter must pass.
 *   Pass your test functions (vitest / jest) in — tenant-core has no test-runner dependency.
 */
import { randomUUID } from 'node:crypto';
import type { AuditLog, Organization, ResourceShare, StorageAdapter, Tenant, TenantContext, TenantDomain, TenantRelationship } from './types.js';
import type {
  AdapterCapabilities,
  TenantCollection,
  TenantDataFilter,
  TenantDBAdapter,
  TenantDocument,
  TenantFindOptions,
} from './adapter.js';
// Runtime values come through the package's OWN name, so dist/testing.js reuses dist/index.js
// (one copy of every class → `instanceof InvalidTenantSlugError` works across entry points).
import {
  UnsupportedStrategyError,
  assertValidTenantSlug,
  InvalidTenantSlugError,
  createTenant,
  assertCollectionName, scopeFilter,
  assertFieldName,
  assertFindOptions,
  matchesFilter,
  compareValues,
  TenantManager,
  OrganizationNotFoundError,
  OrganizationNotEmptyError,
  TenantInOtherOrganizationError,
  InvalidOrganizationSlugError,
  OrganizationSlugTakenError,
} from '@node-tenant/tenant-core';

// Shared data-API helpers live in ./data.ts (main entry); re-exported here for convenience.
export { assertCollectionName, assertFieldName, matchesFilter, compareValues };

// ─── in-memory reference adapter ────────────────────────────────────────────

export interface MemoryAdapterOptions {
  /** Override capabilities (e.g. to simulate MySQL in tests). Default: everything supported. */
  capabilities?: Partial<AdapterCapabilities>;
  displayName?: string;
  unsupportedReason?: TenantDBAdapter['unsupportedReason'];
}

type Stored = { id: string; seq: number; tenantId: string; data: Record<string, unknown> };

function memoryStorage(): StorageAdapter {
  const tenants = new Map<string, Tenant>();
  const orgs = new Map<string, Organization>();
  const domains = new Map<string, TenantDomain>();
  const rels = new Map<string, TenantRelationship>();
  const shares = new Map<string, ResourceShare>();
  const logs: AuditLog[] = [];
  const now = () => new Date();
  return {
    async createTenant(data) {
      if ([...tenants.values()].some((t) => t.slug === data.slug)) {
        throw new Error(`[tenant-memory] Tenant slug "${data.slug}" already exists`);
      }
      const t: Tenant = { id: randomUUID(), ...data, createdAt: now(), updatedAt: now() };
      tenants.set(t.id, t);
      return { ...t };
    },
    async getTenant(id) { const t = tenants.get(id); return t ? { ...t } : null; },
    async getTenantBySlug(slug) { const t = [...tenants.values()].find((x) => x.slug === slug); return t ? { ...t } : null; },
    async claimOrganization(tenantId, organizationId) {
      const t = tenants.get(tenantId);
      if (!t || (t.organizationId && t.organizationId !== organizationId)) return false;
      t.organizationId = organizationId;
      return true;
    },
    async updateTenant(id, data) {
      const t = tenants.get(id);
      if (!t) throw new Error(`Tenant ${id} not found`);
      const u: Tenant = { ...t, ...data, updatedAt: now() };
      if ((u.organizationId as unknown) === null) delete u.organizationId;
      tenants.set(id, u);
      return { ...u };
    },
    async deleteTenant(id) {
      for (const d of domains.values()) if (d.tenantId === id) domains.delete(d.id);
      for (const s of shares.values()) if (s.ownerTenantId === id || s.targetTenantId === id) shares.delete(s.id);
      for (const r of rels.values()) if (r.sourceTenantId === id || r.targetTenantId === id) rels.delete(r.id);
      tenants.delete(id);
    },
    async listTenants(filter) {
      return [...tenants.values()]
        .filter((t) => Object.entries(filter ?? {}).every(([k, v]) => (t as unknown as Record<string, unknown>)[k] === v))
        .map((t) => ({ ...t }));
    },
    async createOrganization(data) {
      if ([...orgs.values()].some((o) => o.slug === data.slug)) {
        throw new Error(`[tenant-memory] Organization slug "${data.slug}" already exists`);
      }
      const o = { id: randomUUID(), ...data, createdAt: now(), updatedAt: now() };
      orgs.set(o.id, o);
      return { ...o };
    },
    async getOrganization(id) { const o = orgs.get(id); return o ? { ...o } : null; },
    async updateOrganization(id, data) {
      const o = orgs.get(id);
      if (!o) throw new Error(`Organization ${id} not found`);
      const u = { ...o, ...data, id, updatedAt: now() };
      orgs.set(id, u);
      return { ...u };
    },
    async deleteOrganization(id) { orgs.delete(id); },
    async listOrganizations() { return [...orgs.values()]; },
    async createDomain(data) {
      const domain = data.domain.toLowerCase();
      if ([...domains.values()].some((d) => d.domain === domain)) throw new Error(`[tenant-memory] Domain "${data.domain}" already exists`);
      const d = { id: randomUUID(), ...data, domain, createdAt: now() }; domains.set(d.id, d); return d;
    },
    async getDomainByHost(host) { return [...domains.values()].find((d) => d.domain === host.toLowerCase()) ?? null; },
    async deleteDomain(id) { domains.delete(id); },
    async createRelationship(data) { const r = { id: randomUUID(), ...data, createdAt: now() }; rels.set(r.id, r); return r; },
    async getRelationships(tenantId) { if (!tenantId) return []; return [...rels.values()].filter((r) => r.sourceTenantId === tenantId || r.targetTenantId === tenantId); },
    async deleteRelationship(id) { rels.delete(id); },
    async createResourceShare(data) { const old = [...shares.values()].find((s) => s.resourceType === data.resourceType && s.resourceId === data.resourceId && s.ownerTenantId === data.ownerTenantId && s.targetTenantId === data.targetTenantId); const s = { ...data, id: old?.id ?? randomUUID(), createdAt: old?.createdAt ?? now() }; shares.set(s.id, s); return s; },
    async getResourceShares(f) {
      // An empty value must never mean "any tenant".
      if (Object.values(f).some((v) => typeof v !== 'string' || !v)) return [];
      return [...shares.values()].filter(
        (s) =>
          (!f.resourceType || s.resourceType === f.resourceType) &&
          (!f.resourceId || s.resourceId === f.resourceId) &&
          (!f.ownerTenantId || s.ownerTenantId === f.ownerTenantId) &&
          (!f.targetTenantId || s.targetTenantId === f.targetTenantId),
      );
    },
    async deleteResourceShare(id) { shares.delete(id); },
    async createAuditLog(data) { const l = { id: randomUUID(), ...data, createdAt: now() }; logs.push(l); return l; },
    async listAuditLogs(tenantId, limit = 100) { return logs.filter((l) => l.tenantId === tenantId).reverse().slice(0, limit); },
  };
}

/**
 * Complete in-memory TenantDBAdapter. Data lives in this process only.
 * Namespaces: tenantId strategy = shared space; schema / database = one space per tenant.
 */
export function createMemoryAdapter(options: MemoryAdapterOptions = {}): TenantDBAdapter<Record<string, unknown>, { namespace: string }> {
  const capabilities: AdapterCapabilities = {
    tenantId: true, schema: true, database: true, migrations: true, ...options.capabilities,
  };
  const spaces = new Map<string, Map<string, Stored[]>>(); // namespace -> collection -> docs
  spaces.set('shared', new Map());
  const applied = new Map<string, Set<string>>(); // namespace -> migration file names
  const storage = memoryStorage();
  let seq = 0;

  const nsOf = (ctx: Pick<TenantContext, 'strategy' | 'slug'>) =>
    ctx.strategy === 'tenantId' ? 'shared' : `${ctx.strategy}:${assertValidTenantSlug(ctx.slug)}`;
  const space = (ns: string) => {
    const s = spaces.get(ns);
    if (!s) throw new Error(`[tenant-memory] ${ns} is not provisioned`);
    return s;
  };
  const docsOf = (ns: string, coll: string) => {
    const s = space(ns);
    if (!s.has(coll)) s.set(coll, []);
    return s.get(coll)!;
  };
  const out = <T extends object>(d: Stored) => ({ ...(d.data as T), id: d.id }) as TenantDocument<T>;

  const adapter: TenantDBAdapter<Record<string, unknown>, { namespace: string }> = {
    name: 'memory',
    displayName: options.displayName ?? 'Memory',
    packageName: '@node-tenant/tenant-core/testing',
    capabilities,
    unsupportedReason: options.unsupportedReason,
    storage,
    scope: (query, tenantId) => scopeFilter(query, 'tenantId', tenantId),
    async switchTo(tenant) {
      const ns = nsOf(tenant);
      space(ns);
      return { namespace: ns };
    },
    async provision(tenant) {
      const ns = nsOf(tenant);
      if (ns !== 'shared' && !spaces.has(ns)) spaces.set(ns, new Map());
    },
    async deprovision(tenant) {
      const ns = nsOf(tenant);
      if (ns !== 'shared') spaces.delete(ns);
    },
    collection<T extends object>(name: string, getContext: () => TenantContext): TenantCollection<T> {
      assertCollectionName(name);
      const scoped = () => {
        const ctx = getContext();
        const ns = nsOf(ctx);
        return { ctx, all: docsOf(ns, name), mine: (d: Stored) => d.tenantId === ctx.id };
      };
      const select = (filter: TenantDataFilter | undefined) => {
        for (const k of Object.keys(filter ?? {})) assertFieldName(k); // validate even if nothing is stored
        const { all, mine } = scoped();
        return all.filter((d) => mine(d) && matchesFilter({ ...d.data, id: d.id }, filter));
      };
      return {
        async insert(doc) {
          const { ctx, all } = scoped();
          const { id: _ignored, ...data } = doc as Record<string, unknown>;
          void _ignored;
          for (const k of Object.keys(data)) assertFieldName(k);
          const stored: Stored = { id: randomUUID(), seq: ++seq, tenantId: ctx.id, data: structuredClone(data) };
          all.push(stored);
          return out<T>(stored);
        },
        async find(filter, opts: TenantFindOptions = {}) {
          let rows = select(filter).sort((a, b) => a.seq - b.seq);
          assertFindOptions(opts);
          const sort = Object.entries(opts.sort ?? {})[0];
          if (sort) {
            const [field, dir] = sort;
            assertFieldName(field);
            rows = rows.sort((a, b) => dir * compareValues(a.data[field], b.data[field]) || a.seq - b.seq);
          }
          if (opts.limit !== undefined) rows = rows.slice(0, opts.limit);
          return rows.map((d) => out<T>(d));
        },
        async findOne(filter) {
          const rows = select(filter).sort((a, b) => a.seq - b.seq);
          return rows[0] ? out<T>(rows[0]) : null;
        },
        async update(filter, patch) {
          const rows = select(filter);
          const { id: _x, ...p } = patch as Record<string, unknown>;
          void _x;
          for (const k of Object.keys(p)) assertFieldName(k);
          for (const d of rows) Object.assign(d.data, structuredClone(p));
          return rows.length;
        },
        async delete(filter) {
          if (!filter || typeof filter !== 'object') throw new Error('[tenant-memory] delete() needs a filter. Use delete({}) to delete all.');
          const { all } = scoped();
          const rows = new Set(select(filter));
          for (let i = all.length - 1; i >= 0; i--) if (rows.has(all[i]!)) all.splice(i, 1);
          return rows.size;
        },
        async count(filter) {
          return select(filter).length;
        },
      };
    },
    async deleteTenantData(tenant) {
      let n = 0;
      for (const [, coll] of spaces.get('shared') ?? new Map<string, Stored[]>()) {
        for (let i = coll.length - 1; i >= 0; i--) if (coll[i]!.tenantId === tenant.id) { coll.splice(i, 1); n++; }
      }
      return n;
    },
    async migrate(tenant, folder) {
      if (capabilities.migrations === 'external') return;
      if (!capabilities.migrations) throw new Error('[tenant-memory] migrations are not supported');
      const ns = nsOf(tenant);
      const done = applied.get(ns) ?? new Set<string>();
      applied.set(ns, done);
      done.add(folder ?? 'default');
    },
    async migrateAll(folder) {
      for (const t of await storage.listTenants()) await adapter.migrate(t, folder);
    },
    async close() {},
  };
  return adapter;
}

/** For tests: which migration folders were applied to a tenant (memory adapter only). */
export type ContractMigrationCheck = (adapter: TenantDBAdapter, tenant: Tenant, ctx: { dbPrefix: string }) => Promise<boolean>;

// ─── the shared contract suite ──────────────────────────────────────────────

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface ContractTestApi {
  describe: ((name: string, fn: () => void) => void) & { skip?: (name: string, fn: () => void) => void };
  it: (name: string, fn: () => Promise<void> | void, timeout?: number) => void;
  expect: any;
  beforeAll: (fn: () => Promise<void> | void, timeout?: number) => void;
  afterAll: (fn: () => Promise<void> | void, timeout?: number) => void;
}

export interface AdapterContractOptions {
  /** Shown in test names, e.g. 'postgres'. */
  name: string;
  /** Build a fresh adapter. Use `dbPrefix` so parallel runs don't collide. */
  createAdapter: (ctx: { dbPrefix: string }) => TenantDBAdapter;
  /** Skip the whole suite (e.g. no database available). */
  skip?: boolean;
  /** Folder with ONE portable migration that creates a table named `contract_notes`. */
  migrationsFolder?: string;
  /**
   * Return true if the `contract_notes` table exists WHERE this tenant's data lives:
   * the shared database (tenantId), the tenant's schema, or the tenant's database.
   */
  verifyMigration?: ContractMigrationCheck;
  /** Per-test timeout in ms (real databases). Default 30 000. */
  timeout?: number;
}

/**
 * The guarantee: every adapter must pass this suite against a real database.
 * create tenant → get → list → scope → data API → strategies → migrate → delete.
 */
export function defineAdapterContractTests(t: ContractTestApi, o: AdapterContractOptions): void {
  const { it, expect, beforeAll, afterAll } = t;
  const describe = o.skip && t.describe.skip ? t.describe.skip : t.describe;
  const run = Math.random().toString(36).slice(2, 8);
  const slug = (s: string) => `${s}_${run}`;
  const timeout = o.timeout ?? 30_000;

  describe(`TenantDBAdapter contract: ${o.name}`, () => {
    let adapter: TenantDBAdapter;
    let tenant: ReturnType<typeof createTenant>;
    const created: string[] = [];
    const add = async (s: string, strategy?: 'tenantId' | 'schema' | 'database') => {
      const t = await tenant.addTenant({ name: s, slug: slug(s), strategy });
      created.push(t.id);
      return t;
    };

    const dbPrefix = `ct${run}_`;
    beforeAll(() => {
      adapter = o.createAdapter({ dbPrefix });
      tenant = createTenant({ strategy: 'tenantId', resolver: 'header', adapter });
    }, timeout);

    afterAll(async () => {
      for (const id of created) {
        try { await tenant.deleteTenant(id, { deleteData: true }); } catch { /* already deleted */ }
      }
      await tenant.close();
    }, timeout);

    // ── declaration ──
    it('declares its name, capabilities and package', () => {
      expect(typeof adapter.name).toBe('string');
      expect(typeof adapter.displayName).toBe('string');
      expect(adapter.packageName).toMatch(/^@node-tenant\//);
      expect(adapter.capabilities.tenantId).toBe(true);
      expect(adapter.capabilities.database).toBe(true);
      expect([true, false, 'external']).toContain(adapter.capabilities.migrations);
    });

    // ── storage ──
    it('create tenant → get (id + slug) → list', async () => {
      const acme = await add('acme');
      expect(acme).toMatchObject({ slug: slug('acme'), status: 'active', strategy: 'tenantId' });
      expect((await tenant.getTenant(acme.id))?.slug).toBe(slug('acme'));
      expect((await tenant.getTenant(slug('acme')))?.id).toBe(acme.id);
      expect((await tenant.listTenants()).map((x) => x.id)).toContain(acme.id);
    }, timeout);

    it('rejects a duplicate slug, also under concurrency (exactly one wins)', async () => {
      const results = await Promise.allSettled([0, 1, 2].map(() => tenant.addTenant({ name: 'dup', slug: slug('dup') })));
      const ok = results.filter((r) => r.status === 'fulfilled') as PromiseFulfilledResult<Tenant>[];
      expect(ok).toHaveLength(1);
      created.push(ok[0]!.value.id);
      expect((await tenant.listTenants()).filter((x) => x.slug === slug('dup'))).toHaveLength(1);
    }, timeout);

    it('rejects an unsafe slug before any database statement', async () => {
      await expect(tenant.addTenant({ name: 'x', slug: 'x"; DROP TABLE tenants; --' })).rejects.toThrow(InvalidTenantSlugError);
      await expect(
        adapter.provision({ id: 'x', name: 'x', slug: "x'; DROP DATABASE y; --", strategy: 'database', status: 'active', config: {} }),
      ).rejects.toThrow(InvalidTenantSlugError);
    }, timeout);

    // ── data layer: tenantId strategy ──
    it('scope(query, tenantId) adds the tenant to a native query', () => {
      const scoped = adapter.scope({} as never, 'tenant-123');
      expect(adapter.scope(scoped, 'tenant-123')).toEqual(scoped);
      expect(() => adapter.scope(scoped, 'tenant-456')).toThrow(/another tenant/);
      expect(JSON.stringify(scoped)).toContain('tenant-123');
    });

    it('data API: each tenant sees only its own documents', async () => {
      await add('iso_a');
      await add('iso_b');
      const users = () => tenant.db<{ name: string }>('contract_users');
      const rahul = await tenant.runAsTenant(slug('iso_a'), () => users().insert({ name: 'Rahul' }));
      await tenant.runAsTenant(slug('iso_b'), () => users().insert({ name: 'Priya' }));
      expect(rahul).toMatchObject({ name: 'Rahul' });
      expect(typeof rahul.id).toBe('string');
      expect(await tenant.runAsTenant(slug('iso_a'), () => users().find())).toEqual([{ id: rahul.id, name: 'Rahul' }]);
      expect(await tenant.runAsTenant(slug('iso_b'), () => users().findOne({ id: rahul.id }))).toBeNull();
      expect(await tenant.runAsTenant(slug('iso_b'), () => users().update({}, { name: 'hacked' }))).toBe(1);
      expect(await tenant.runAsTenant(slug('iso_b'), () => users().delete({ name: 'Rahul' }))).toBe(0);
      expect((await tenant.runAsTenant(slug('iso_a'), () => users().findOne({ id: rahul.id })))?.name).toBe('Rahul');
      expect(await tenant.runAsTenant(slug('iso_b'), () => users().count())).toBe(1);
    }, timeout);

    it('data API: filters are type-strict, null matches missing, sort + limit work', async () => {
      await add('filters');
      const items = () => tenant.db('contract_items');
      await tenant.runAsTenant(slug('filters'), async () => {
        await items().insert({ name: 'b', n: 10, ok: true, tag: null });
        await items().insert({ name: 'a', n: 9, ok: false });
        await items().insert({ name: 'c', n: 100, ok: true, tag: 'x' });
        await items().insert({ name: 'd', n: '10', ok: 'true' });
        expect((await items().find({ n: 10 })).map((d) => d['name'])).toEqual(['b']);
        expect((await items().find({ n: '10' })).map((d) => d['name'])).toEqual(['d']);
        expect((await items().find({ ok: true })).map((d) => d['name'])).toEqual(['b', 'c']);
        expect((await items().find({ tag: null })).map((d) => d['name'])).toEqual(['b', 'a', 'd']);
        expect((await items().find({}, { sort: { name: 1 } })).map((d) => d['name'])).toEqual(['a', 'b', 'c', 'd']);
        expect((await items().find({ ok: true }, { sort: { n: -1 } })).map((d) => d['name'])).toEqual(['c', 'b']);
        expect((await items().find({}, { limit: 2 })).map((d) => d['name'])).toEqual(['b', 'a']);
        expect(await items().update({ ok: true }, { done: true })).toBe(2);
        expect(await items().count({ done: true })).toBe(2);
        expect(await items().delete({ n: 9 })).toBe(1);
        expect(await items().count()).toBe(3);
      });
    }, timeout);

    it('data API: refuses to run without a tenant context', async () => {
      await expect(tenant.db('contract_users').find()).rejects.toThrow(/No tenant context/);
    }, timeout);

    it('data API: rejects unsafe collection and field names', async () => {
      await add('names');
      await tenant.runAsTenant(slug('names'), async () => {
        expect(() => tenant.db('users; DROP TABLE tenants')).toThrow(/Invalid collection name/);
        await expect(tenant.db('contract_users').find({ "x') OR 1=1 --": 1 })).rejects.toThrow(/Invalid field name/);
        await expect(tenant.db('contract_users').insert({ tenantId: 'someone-else' })).rejects.toThrow(/reserved/);
        await expect(tenant.db('contract_users').find({ tenantId: 'someone-else' })).rejects.toThrow(/reserved/);
      });
    }, timeout);

    it('deleteTenant({ deleteData: true }) removes only that tenant’s documents', async () => {
      const gone = await add('gone');
      await add('stays');
      await tenant.runAsTenant(slug('gone'), () => tenant.db('contract_users').insert({ name: 'x' }));
      await tenant.runAsTenant(slug('stays'), () => tenant.db('contract_users').insert({ name: 'y' }));
      const result = await tenant.deleteTenant(gone.id, { deleteData: true });
      expect(result.deletedDocuments).toBeGreaterThanOrEqual(1);
      expect(await tenant.getTenant(gone.id)).toBeNull();
      expect(await tenant.runAsTenant(slug('stays'), () => tenant.db('contract_users').count())).toBe(1);
    }, timeout);

    // ── capabilities ──
    for (const strategy of ['schema', 'database'] as const) {
      it(`'${strategy}' strategy: ${strategy === 'schema' ? 'per-schema' : 'per-database'} isolation, or a startup error if unsupported`, async () => {
        if (!adapter.capabilities[strategy]) {
          expect(() => createTenant({ strategy, adapter })).toThrow(UnsupportedStrategyError);
          await expect(tenant.addTenant({ name: 'x', slug: slug(`no_${strategy}`), strategy })).rejects.toThrow(UnsupportedStrategyError);
          return;
        }
        const s1 = await add(`${strategy}_1`, strategy);
        const s2 = await add(`${strategy}_2`, strategy);
        const notes = () => tenant.db<{ text: string }>('contract_notes_data');
        await tenant.runAsTenant(s1.slug, () => notes().insert({ text: 'one' }));
        await tenant.runAsTenant(s2.slug, () => notes().insert({ text: 'two' }));
        expect((await tenant.runAsTenant(s1.slug, () => notes().find())).map((d) => d.text)).toEqual(['one']);
        expect((await tenant.runAsTenant(s2.slug, () => notes().find())).map((d) => d.text)).toEqual(['two']);
        expect(await adapter.switchTo(s1)).toBeTruthy();
        await tenant.deleteTenant(s1.id, { deleteData: true });
        // re-created with the same slug → a fresh, empty schema / database
        const again = await add(`${strategy}_1`, strategy);
        expect(await tenant.runAsTenant(again.slug, () => notes().count())).toBe(0);
      }, timeout * 2);
    }

    // ── migrations ──
    it('migrations follow capabilities.migrations', async () => {
      const m = await add('migr');
      if (adapter.capabilities.migrations === false) {
        await expect(tenant.migrate(m.id, o.migrationsFolder)).rejects.toThrow();
        return;
      }
      if (adapter.capabilities.migrations === 'external') {
        await expect(tenant.migrate(m.id, o.migrationsFolder)).resolves.toBeUndefined();
        return;
      }
      await tenant.migrate(m.id, o.migrationsFolder);
      await tenant.migrate(m.id, o.migrationsFolder); // idempotent: already-applied files are skipped
      if (o.verifyMigration) expect(await o.verifyMigration(adapter, m, { dbPrefix })).toBe(true);
      // schema / database tenants: the table must land in THEIR schema / database
      for (const strategy of ['schema', 'database'] as const) {
        if (!adapter.capabilities[strategy]) continue;
        const t = await add(`migr_${strategy}`, strategy);
        if (o.verifyMigration) expect(await o.verifyMigration(adapter, t, { dbPrefix })).toBe(false);
        await tenant.migrate(t.id, o.migrationsFolder);
        await tenant.migrate(t.id, o.migrationsFolder);
        if (o.verifyMigration) expect(await o.verifyMigration(adapter, t, { dbPrefix })).toBe(true);
      }
      await expect(tenant.migrateAll(o.migrationsFolder)).resolves.toBeUndefined();
    }, timeout * 2);

    // ── organizations (same cases as defineOrganizationContractTests) ──
    organizationCases(t, () => tenant.manager, slug, timeout, (id) => created.push(id));

    // ── delete ──
    it('delete tenant → get returns null', async () => {
      const bye = await add('bye');
      await tenant.deleteTenant(bye.id, { deleteData: true });
      expect(await tenant.getTenant(bye.id)).toBeNull();
      expect(await tenant.getTenant(slug('bye'))).toBeNull();
    }, timeout);

    it('data API: limit 0 returns nothing', async () => {
      const u = await add('limit0');
      await tenant.runAsTenant(u.id, async () => {
        await tenant.db('limit_notes').insert({ a: 1 });
        expect(await tenant.db('limit_notes').find({}, { limit: 0 })).toEqual([]);
        expect((await tenant.db('limit_notes').find({}, { limit: 1 })).length).toBe(1);
      });
    }, timeout);

    it('a share is only valid for exactly this resource id (case and accents count)', async () => {
      const a = await add('share_a');
      const b = await add('share_b');
      await tenant.manager.shareResource({ resourceType: 'doc', resourceId: 'aBcD', ownerTenantId: a.id, targetTenantId: b.id, permission: 'read' });
      const can = (resourceId: string) => tenant.manager.canAccessResource({ tenantId: b.id, resourceType: 'doc', resourceId, required: 'read' });
      expect([await can('aBcD'), await can('AbCd'), await can('àBcD')]).toEqual([true, false, false]);
    }, timeout);

    it('two servers: a tenant that is deleted and created again works on both, and migrations run once', async () => {
      const second = o.createAdapter({ dbPrefix });
      const other = createTenant({ strategy: 'tenantId', resolver: 'header', adapter: second });
      try {
        for (const strategy of ['database', 'schema'] as const) {
          if (!adapter.capabilities[strategy]) continue;
          const old = await add(`again_${strategy}`, strategy);
          if (!(await other.getTenant(old.id))) return; // an in-memory adapter: every instance is its own world
          await other.runAsTenant(old.slug, () => other.db('again_notes').insert({ old: true }));
          await tenant.deleteTenant(old.id, { deleteData: true });
          const fresh = await add(`again_${strategy}`, strategy);
          await other.runAsTenant(fresh.slug, () => other.db('again_notes').insert({ old: false }));
          expect(await tenant.runAsTenant(fresh.slug, () => tenant.db('again_notes').find())).toHaveLength(1);
          if (o.migrationsFolder && adapter.capabilities.migrations === true) {
            await Promise.all([tenant, other, tenant, other].map((x) => x.migrate(fresh.id, o.migrationsFolder)));
          }
        }
      } finally {
        await other.close();
      }
    }, timeout);

    it('data API: an undefined filter value matches nothing (it never deletes or changes rows)', async () => {
      const u = await add('undef');
      await tenant.runAsTenant(u.id, async () => {
        const c = tenant.db('undef_notes');
        const saved = await c.insert({ title: 'no email here' });
        await c.insert({ title: 'null email', email: null });
        for (const field of ['email', 'id']) {
          const filter = { [field]: undefined } as unknown as TenantDataFilter;
          expect([field, 'delete', await c.delete(filter)]).toEqual([field, 'delete', 0]);
          expect([field, 'update', await c.update(filter, { changed: true })]).toEqual([field, 'update', 0]);
          expect([field, 'find', await c.find(filter)]).toEqual([field, 'find', []]);
          expect([field, 'findOne', await c.findOne(filter)]).toEqual([field, 'findOne', null]);
          expect([field, 'count', await c.count(filter)]).toEqual([field, 'count', 0]);
        }
        expect(await c.count()).toBe(2);
        expect(await c.count({ email: null })).toBe(2); // null still matches missing or null
        expect((await c.find({ id: saved.id })).map((d) => d['title'])).toEqual(['no email here']);
      });
    }, timeout);

    it('delete tenant → its domains, shares and relationships go too', async () => {
      const gone = await add('gone_links');
      const stays = await add('links_stay');
      const host = `www.${slug('links').replace(/_/g, '-')}.com`;
      await tenant.storage.createDomain({ tenantId: gone.id, domain: host.toUpperCase(), isPrimary: true });
      expect((await tenant.storage.getDomainByHost(host))?.tenantId).toBe(gone.id); // saved in lower case
      const doc = { resourceType: 'doc', resourceId: slug('d'), permission: 'read' as const };
      await tenant.manager.shareResource({ ...doc, ownerTenantId: gone.id, targetTenantId: stays.id });
      await tenant.manager.createRelationship(gone.id, stays.id, 'partner');
      const canRead = () => tenant.manager.canAccessResource({ tenantId: stays.id, resourceType: 'doc', resourceId: slug('d'), required: 'read' });
      expect(await canRead()).toBe(true);

      await tenant.deleteTenant(gone.id, { deleteData: true });
      expect(await canRead()).toBe(false);
      expect(await tenant.manager.getRelationships(stays.id)).toEqual([]);
      await tenant.storage.createDomain({ tenantId: stays.id, domain: host, isPrimary: true }); // free again
      expect((await tenant.storage.getDomainByHost(host))?.tenantId).toBe(stays.id);
    }, timeout);

    it('ensureTenant() is safe under concurrency: every call returns the same, ready tenant', async () => {
      const strategy = adapter.capabilities.schema ? 'schema' : 'database';
      // two setups = two servers starting at the same time
      const other = createTenant({ strategy: 'tenantId', resolver: 'header', adapter });
      const all = await Promise.all(
        Array.from({ length: 8 }, (_, i) => (i % 2 ? tenant : other).ensureTenant({ name: 'ens', slug: slug('ens'), strategy })),
      );
      created.push(all[0]!.id);
      expect(new Set(all.map((x) => x.id)).size).toBe(1);
      const n = await tenant.runAsTenant(all[0]!.id, async () => {
        await tenant.db('ens_notes').insert({ ok: true });
        return tenant.db('ens_notes').count();
      });
      expect(n).toBe(1);
    }, timeout);
  });
}

// ─── organizations: shared contract for every StorageAdapter ────────────────

export interface OrganizationContractOptions {
  /** Shown in test names, e.g. 'prisma-postgres'. */
  name: string;
  /** Build the storage under test (called once, in beforeAll). */
  createStorage: () => StorageAdapter | Promise<StorageAdapter>;
  /** Skip the whole suite (e.g. no database available). */
  skip?: boolean;
  /** Close connections / drop the throwaway database (called once, in afterAll). */
  close?: () => Promise<void> | void;
  /** Per-test timeout in ms. Default 30 000. */
  timeout?: number;
}

/**
 * Organization rules every storage adapter must follow (also part of defineAdapterContractTests):
 * create / update / list, attach / detach, list tenants for an organization, delete rules.
 */
export function defineOrganizationContractTests(t: ContractTestApi, o: OrganizationContractOptions): void {
  const describe = o.skip && t.describe.skip ? t.describe.skip : t.describe;
  const run = Math.random().toString(36).slice(2, 8);
  const slug = (s: string) => `${s}_${run}`;
  const timeout = o.timeout ?? 30_000;
  describe(`Organization contract: ${o.name}`, () => {
    let manager: TenantManager;
    const created: string[] = [];
    t.beforeAll(async () => {
      manager = new TenantManager({ storage: await o.createStorage() });
    }, timeout);
    t.afterAll(async () => {
      for (const id of created) {
        try { await manager.deleteTenant(id); } catch { /* already deleted */ }
      }
      await o.close?.();
    }, timeout);
    organizationCases(t, () => manager, slug, timeout, (id) => created.push(id));
  });
}

function organizationCases(
  t: ContractTestApi,
  getManager: () => TenantManager,
  slug: (s: string) => string,
  timeout: number,
  track: (tenantId: string) => void,
): void {
  const { it, expect } = t;
  const orgSlugs: string[] = [];
  const newOrg = async (s: string) => {
    orgSlugs.push(slug(`org_${s}`));
    return getManager().createOrganization({ name: `Org ${s}`, slug: slug(`org_${s}`) });
  };
  const newTenant = async (s: string, organizationId?: string) => {
    const tn = await getManager().createTenant({
      name: s, slug: slug(`ot_${s}`), strategy: 'tenantId', status: 'active', config: {}, organizationId,
    });
    track(tn.id);
    return tn;
  };
  const ids = (list: Tenant[]) => list.map((x) => x.id).sort();
  const orgIdOf = async (tenantId: string) => (await getManager().getTenant(tenantId))?.organizationId ?? undefined;

  it('organizations: create → get → update → list', async () => {
    const m = getManager();
    const org = await newOrg('crud');
    expect(org).toMatchObject({ name: 'Org crud', slug: slug('org_crud') });
    expect(typeof org.id).toBe('string');
    expect((await m.getOrganization(org.id))?.slug).toBe(slug('org_crud'));
    const renamed = await m.updateOrganization(org.id, { name: 'Renamed', id: 'hijack' } as Partial<Organization>);
    expect(renamed.id).toBe(org.id);
    expect(renamed.name).toBe('Renamed');
    expect((await m.getOrganization(org.id))?.name).toBe('Renamed');
    expect((await m.listOrganizations()).map((x) => x.id)).toContain(org.id);
    await expect(m.updateOrganization('no-such-org', { name: 'x' })).rejects.toThrow(OrganizationNotFoundError);
    expect(await m.getOrganization('no-such-org')).toBeNull();
  }, timeout);

  it('organizations: slug rules, unique slugs (also under concurrency), find by slug', async () => {
    const m = getManager();
    for (const bad of ['Acme Group', 'acme-group', '', 'x'.repeat(51), "a'; DROP TABLE x; --"]) {
      await expect(m.createOrganization({ name: 'Bad', slug: bad })).rejects.toThrow(InvalidOrganizationSlugError);
    }
    const org = await newOrg('unique');
    await expect(m.createOrganization({ name: 'Copy', slug: org.slug })).rejects.toThrow(OrganizationSlugTakenError);
    orgSlugs.push(slug('org_race'));
    const results = await Promise.allSettled(
      [0, 1, 2].map(() => m.createOrganization({ name: 'Race', slug: slug('org_race') })),
    );
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    for (const r of results) if (r.status === 'rejected') expect(r.reason).toBeInstanceOf(OrganizationSlugTakenError);
    expect((await m.listOrganizations()).filter((o) => o.slug === slug('org_race'))).toHaveLength(1);

    expect((await m.getOrganizationBySlug(org.slug))?.id).toBe(org.id);
    expect(await m.getOrganizationBySlug('no_such_org')).toBeNull();
    const other = await newOrg('unique_other');
    await expect(m.updateOrganization(other.id, { slug: org.slug })).rejects.toThrow(OrganizationSlugTakenError);
    await expect(m.updateOrganization(other.id, { slug: 'Bad Slug' })).rejects.toThrow(InvalidOrganizationSlugError);
    orgSlugs.push(slug('org_renamed'));
    expect((await m.updateOrganization(other.id, { slug: slug('org_renamed') })).slug).toBe(slug('org_renamed'));
  }, timeout);

  it('organizations: attach / detach / list tenants for an organization', async () => {
    const m = getManager();
    const org = await newOrg('attach');
    const other = await newOrg('attach_other');
    const a = await newTenant('att_a');
    const b = await newTenant('att_b');
    const loose = await newTenant('att_loose');
    const attached: string[] = [];
    const detached: string[] = [];
    m.on('organization.tenant.attached', (e) => { attached.push(`${e.organizationId}:${e.tenantId}`); });
    m.on('organization.tenant.detached', (e) => { detached.push(`${e.organizationId}:${e.tenantId}`); });

    expect((await m.attachTenant(a.id, org.id)).organizationId).toBe(org.id);
    await m.attachTenant(b.id, org.id);
    await m.attachTenant(b.id, org.id); // same organization again: no-op
    expect(ids(await m.getTenantsForOrg(org.id))).toEqual([a.id, b.id].sort());
    expect(await m.getTenantsForOrg(other.id)).toEqual([]);
    expect(await orgIdOf(loose.id)).toBeUndefined();

    // never moved silently to another organization
    await expect(m.attachTenant(a.id, other.id)).rejects.toThrow(TenantInOtherOrganizationError);
    await expect(m.updateTenant(a.id, { organizationId: other.id })).rejects.toThrow(TenantInOtherOrganizationError);
    expect(await orgIdOf(a.id)).toBe(org.id);
    // both sides must exist
    await expect(m.attachTenant('no-such-tenant', org.id)).rejects.toThrow(/not found/);
    await expect(m.attachTenant(loose.id, 'no-such-org')).rejects.toThrow(OrganizationNotFoundError);
    await expect(m.getTenantsForOrg('no-such-org')).rejects.toThrow(OrganizationNotFoundError);

    const out = await m.detachTenant(a.id);
    expect(out.organizationId ?? undefined).toBeUndefined();
    expect(await orgIdOf(a.id)).toBeUndefined();
    expect(ids(await m.getTenantsForOrg(org.id))).toEqual([b.id]);
    expect(ids(await m.listTenants({ organizationId: org.id }))).toEqual([b.id]);
    await m.detachTenant(a.id); // not attached: no-op
    // a detached tenant can join another organization
    await m.attachTenant(a.id, other.id);
    expect(ids(await m.getTenantsForOrg(other.id))).toEqual([a.id]);

    await new Promise((r) => setTimeout(r, 0)); // events are delivered asynchronously
    expect(attached).toEqual([`${org.id}:${a.id}`, `${org.id}:${b.id}`, `${other.id}:${a.id}`]);
    expect(detached).toEqual([`${org.id}:${a.id}`]);
    expect((await m.storage.listAuditLogs(a.id)).map((l) => l.action)).toEqual(
      expect.arrayContaining(['organization.tenant.attached', 'organization.tenant.detached']),
    );
  }, timeout);

  it('organizations: a new tenant can only join an existing organization', async () => {
    const m = getManager();
    const org = await newOrg('create');
    const tn = await newTenant('created_in', org.id);
    expect(ids(await m.getTenantsForOrg(org.id))).toEqual([tn.id]);
    await expect(
      m.createTenant({ name: 'x', slug: slug('ot_ghost'), strategy: 'tenantId', status: 'active', config: {}, organizationId: 'no-such-org' }),
    ).rejects.toThrow(OrganizationNotFoundError);
    expect(await m.getTenantBySlug(slug('ot_ghost'))).toBeNull();
  }, timeout);

  it('organizations: delete is refused while tenants remain; detachTenants clears them', async () => {
    const m = getManager();
    const org = await newOrg('del');
    const a = await newTenant('del_a', org.id);
    const b = await newTenant('del_b', org.id);

    const err = await m.deleteOrganization(org.id).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(OrganizationNotEmptyError);
    expect((err as OrganizationNotEmptyError).tenantIds.sort()).toEqual([a.id, b.id].sort());
    expect(await m.getOrganization(org.id)).not.toBeNull();
    expect(await orgIdOf(a.id)).toBe(org.id);

    const deleted: string[] = [];
    m.on('organization.deleted', (e) => { deleted.push(e.organizationId); });
    await m.deleteOrganization(org.id, { detachTenants: true });
    expect(await m.getOrganization(org.id)).toBeNull();
    expect(await m.getTenant(a.id)).not.toBeNull(); // tenants stay
    expect(await orgIdOf(a.id)).toBeUndefined();
    expect(await orgIdOf(b.id)).toBeUndefined();
    expect(await m.listTenants({ organizationId: org.id })).toEqual([]);

    const empty = await newOrg('del_empty');
    await m.deleteOrganization(empty.id);
    expect(await m.getOrganization(empty.id)).toBeNull();
    await expect(m.deleteOrganization(empty.id)).rejects.toThrow(OrganizationNotFoundError);
    await new Promise((r) => setTimeout(r, 0));
    expect(deleted).toEqual([org.id, empty.id]);
  }, timeout);

  t.afterAll(async () => {
    // remove organizations this run created (tenants are removed by the caller)
    const m = getManager();
    for (const org of await m.listOrganizations().catch(() => [] as Organization[])) {
      if (orgSlugs.includes(org.slug)) {
        try { await m.deleteOrganization(org.id, { detachTenants: true }); } catch { /* ignore */ }
      }
    }
  }, timeout);
}
