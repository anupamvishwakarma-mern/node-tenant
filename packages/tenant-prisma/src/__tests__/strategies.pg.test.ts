/**
 * schema + database strategies of useTenantPrisma on REAL PostgreSQL.
 * Opt-in: set TENANT_TEST_PG_URL (docker-compose.test.yml: postgres on port 55432; `pnpm test:adapters` sets it).
 *
 * Builds throwaway databases (dropped in afterAll):
 *   prisma_strat_<run>_schema  with schemas public, acme, globex, app_acme   (schema strategy)
 *   prisma_strat_<run>_acme / _globex                                       (database strategy)
 * Each gets the tables of test/schema-pg.prisma via `prisma db push`.
 */
import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TenantContextManager, type TenantStrategy } from '@node-tenant/tenant-core';
import { PrismaClient } from '../../test/generated-pg/index.js';
import { useTenantPrisma } from '../index.js';

const URL_ENV = process.env['TENANT_TEST_PG_URL'];
const pkgDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const RUN = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
const DB = { schema: `prisma_strat_${RUN}_schema`, acme: `prisma_strat_${RUN}_acme`, globex: `prisma_strat_${RUN}_globex` };

const urlFor = (db: string, schema?: string) => {
  const u = new URL(URL_ENV!);
  u.pathname = `/${db}`;
  if (schema) u.searchParams.set('schema', schema);
  return u.toString();
};

function push(url: string) {
  const r = spawnSync('npx', ['prisma', 'db', 'push', '--schema', 'test/schema-pg.prisma', '--skip-generate'], {
    cwd: pkgDir,
    env: { ...process.env, PRISMA_PG_URL: url },
    encoding: 'utf8',
    shell: process.platform === 'win32',
  });
  if (r.status !== 0) throw new Error(`prisma db push failed for ${url}:\n${r.stdout}\n${r.stderr}`);
}

const clients: PrismaClient[] = [];
const client = (url: string) => {
  const c = new PrismaClient({ datasourceUrl: url });
  clients.push(c);
  return c;
};

let shared: PrismaClient;
const pool: Record<string, PrismaClient> = {};
const calls: string[] = [];
const schemaOpts = { getClient: (k: string) => (calls.push(k), pool[`schema:${k}`]) };
const dbOpts = { getClient: (k: string) => pool[`db:${k}`] };

const as = <T>(slug: string, strategy: TenantStrategy, fn: () => Promise<T>) =>
  TenantContextManager.run({ id: `id_${slug}`, slug, strategy, config: {} }, fn);

describe.skipIf(!URL_ENV)('schema / database strategy on PostgreSQL', () => {
  beforeAll(() => {
    for (const s of ['public', 'acme', 'globex', 'app_acme']) push(urlFor(DB.schema, s));
    push(urlFor(DB.acme));
    push(urlFor(DB.globex));
    shared = client(urlFor(DB.schema, 'public'));
    for (const s of ['acme', 'globex', 'app_acme']) pool[`schema:${s}`] = client(urlFor(DB.schema, s));
    pool['db:acme'] = client(urlFor(DB.acme));
    pool['db:globex'] = client(urlFor(DB.globex));
  }, 120_000);

  beforeEach(async () => {
    for (const c of [shared, ...Object.values(pool)]) {
      await c.comment.deleteMany();
      await c.post.deleteMany();
      await c.user.deleteMany();
    }
  });

  afterAll(async () => {
    for (const c of clients) await c.$disconnect();
    const admin = new PrismaClient({ datasourceUrl: URL_ENV });
    for (const db of Object.values(DB)) await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${db}" WITH (FORCE)`);
    await admin.$disconnect();
  });

  describe.each([
    { strategy: 'schema' as const, opts: schemaOpts },
    { strategy: 'database' as const, opts: dbOpts },
  ])('$strategy', ({ strategy, opts }) => {
    const db = () => useTenantPrisma(shared, opts);

    it('a row written by acme is invisible to globex and to the shared client', async () => {
      await as('acme', strategy, () => db().user.create({ data: { tenantId: 'x', name: 'Rahul' } }));
      expect(await as('acme', strategy, () => db().user.count())).toBe(1);
      expect(await as('globex', strategy, () => db().user.count())).toBe(0);
      expect(await shared.user.count()).toBe(0);
    });

    it('50 interleaved concurrent requests never cross tenants', async () => {
      const jobs = Array.from({ length: 50 }, (_, i) => {
        const slug = i % 2 ? 'acme' : 'globex';
        return as(slug, strategy, async () => {
          await db().user.create({ data: { tenantId: 'x', name: `${slug}-${i}` } });
          await new Promise((r) => setTimeout(r, Math.random() * 10));
          const names = (await db().user.findMany()).map((u) => u.name);
          return names.every((n) => n.startsWith(`${slug}-`));
        });
      });
      expect((await Promise.all(jobs)).every(Boolean)).toBe(true);
      expect(await as('acme', strategy, () => db().user.count())).toBe(25);
      expect(await as('globex', strategy, () => db().user.count())).toBe(25);
    });

    it('interactive $transaction stays in the tenant’s schema/database', async () => {
      await as('acme', strategy, () =>
        db().$transaction(async (tx) => {
          const u = await tx.user.create({ data: { tenantId: 'x', name: 'T' } });
          await tx.post.create({ data: { tenantId: 'x', title: 'p', authorId: u.id } });
        }),
      );
      expect(await as('acme', strategy, () => db().post.count())).toBe(1);
      expect(await as('globex', strategy, () => db().post.count())).toBe(0);
    });

    it('raw SQL runs in the tenant’s own schema/database', async () => {
      await as('globex', strategy, () => db().user.create({ data: { tenantId: 'x', name: 'G' } }));
      const rows = await as('globex', strategy, () => db().$queryRawUnsafe<{ name: string }[]>('SELECT name FROM "User"'));
      expect(rows.map((r) => r.name)).toEqual(['G']);
      expect(await as('acme', strategy, () => db().$queryRawUnsafe('SELECT name FROM "User"'))).toEqual([]);
    });
  });

  it('schemaPrefix routes acme to app_acme', async () => {
    const o = { ...schemaOpts, schemaPrefix: 'app' };
    await as('acme', 'schema', () => useTenantPrisma(shared, o).user.create({ data: { tenantId: 'x', name: 'P' } }));
    expect(await pool['schema:app_acme']!.user.count()).toBe(1);
    expect(await pool['schema:acme']!.user.count()).toBe(0);
  });

  it('getClient is called once per schema (client cached)', async () => {
    const before = calls.filter((k) => k === 'globex').length;
    for (let i = 0; i < 5; i++) await as('globex', 'schema', () => useTenantPrisma(shared, schemaOpts).user.count());
    expect(calls.filter((k) => k === 'globex').length - before).toBeLessThanOrEqual(1);
  });

  it('a tenant without a client gets an error, never another tenant’s data', async () => {
    await expect(as('missing', 'schema', async () => useTenantPrisma(shared, { getClient: () => undefined }))).rejects.toThrow(
      /returned nothing/,
    );
  });
});
