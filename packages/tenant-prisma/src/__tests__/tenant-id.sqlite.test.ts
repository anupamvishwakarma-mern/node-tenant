/**
 * tenantId strategy against a REAL Prisma client (SQLite, test/schema.prisma).
 * `pnpm test` runs `prisma generate` + `prisma db push` first (see package.json "pretest").
 *
 * Covers audit gaps 1–9 (AUDIT.md) with real queries.
 */
import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import { TenantContextManager, getTenantDataCleaners } from '@node-tenant/tenant-core';
import { PrismaClient } from '../../test/generated/index.js';
import { useTenantPrisma, createTenantIdClient } from '../index.js';

const base = new PrismaClient();
const as = <T>(id: string, fn: () => Promise<T>) =>
  TenantContextManager.run({ id, slug: id, strategy: 'tenantId', config: {} }, async () => await fn());

let db: ReturnType<typeof createTenantIdClient<PrismaClient>>;
let bUser: { id: string };
let bPost: { id: string };

beforeAll(async () => {
  db = createTenantIdClient(base, { deleteWithTenant: false });
});

beforeEach(async () => {
  await base.badge.deleteMany();
  await base.comment.deleteMany();
  await base.post.deleteMany();
  await base.user.deleteMany();
  await base.country.deleteMany();
  await base.user.create({ data: { tenantId: 'A', name: 'Rahul' } });
  bUser = await base.user.create({ data: { tenantId: 'B', name: 'Priya' } });
  bPost = await base.post.create({ data: { tenantId: 'B', title: 'B secret', authorId: bUser.id } });
});

afterAll(async () => {
  // leave the shared test.db as other files expect it (no rows pointing to users)
  await base.badge.deleteMany();
  await base.comment.deleteMany();
  await base.$disconnect();
});

const names = async (tenantId: string) =>
  (await base.user.findMany({ where: { tenantId }, orderBy: { name: 'asc' } })).map((u) => u.name);

describe('reads', () => {
  it('findMany / count / aggregate / groupBy only see the current tenant', async () => {
    await as('A', async () => {
      expect((await db.user.findMany()).map((u) => u.name)).toEqual(['Rahul']);
      expect(await db.user.count()).toBe(1);
      expect((await db.user.aggregate({ _count: true }))._count).toBe(1);
      expect(await db.user.groupBy({ by: ['tenantId'], _count: true })).toEqual([{ tenantId: 'A', _count: 1 }]);
    });
  });

  it('gap 1: a filter on another tenant is refused, and changes nothing (same rule as tenantIdPlugin)', async () => {
    const before = await base.user.count();
    await as('A', async () => {
      for (const tenantId of ['B', '', { not: 'A' }, { in: ['A', 'B'] }, { in: [] }, { equals: 'B' }] as any[]) {
        await expect(db.user.findMany({ where: { tenantId } })).rejects.toThrow(/Refusing a filter/);
        await expect(db.user.deleteMany({ where: { tenantId } })).rejects.toThrow(/Refusing a filter/);
        await expect(db.user.updateMany({ where: { tenantId }, data: { name: 'x' } })).rejects.toThrow(/Refusing a filter/);
      }
      for (const tenantId of ['A', undefined, { equals: 'A' }, { in: ['A'] }] as any[]) {
        expect((await db.user.findMany({ where: { tenantId } })).map((r) => r.name)).toEqual(['Rahul']);
      }
    });
    expect(await base.user.count()).toBe(before);
  });

  it('gap 2: findUnique / findUniqueOrThrow / findFirstOrThrow cannot read another tenant', async () => {
    await as('A', async () => {
      expect(await db.user.findUnique({ where: { id: bUser.id } })).toBeNull();
      await expect(db.user.findUniqueOrThrow({ where: { id: bUser.id } })).rejects.toThrow();
      await expect(db.user.findFirstOrThrow({ where: { name: 'Priya' } })).rejects.toThrow();
    });
  });

  it('relation includes only reach the tenant’s own rows', async () => {
    const users = await as('B', () => db.user.findMany({ include: { posts: true } }));
    expect(users[0]!.posts.map((p) => p.title)).toEqual(['B secret']);
  });
});

describe('writes', () => {
  it('create / createMany / createManyAndReturn stamp the current tenant', async () => {
    await as('A', async () => {
      await db.user.create({ data: { name: 'Amit' } as any });
      await db.user.createMany({ data: [{ name: 'Neha' } as any] });
      const created = await db.user.createManyAndReturn({ data: [{ name: 'Ravi' } as any] });
      expect(created[0]!.tenantId).toBe('A');
    });
    expect(await names('A')).toEqual(['Amit', 'Neha', 'Rahul', 'Ravi']);
  });

  it('gap 3: create / createMany with another tenantId is refused', async () => {
    await as('A', async () => {
      await expect(db.user.create({ data: { name: 'x', tenantId: 'B' } })).rejects.toThrow(/Refusing/);
      await expect(db.user.createMany({ data: [{ name: 'x', tenantId: 'B' }] })).rejects.toThrow(/Refusing/);
    });
    expect(await names('B')).toEqual(['Priya']);
  });

  it('gap 5: update / updateMany / delete / deleteMany cannot touch another tenant', async () => {
    await as('A', async () => {
      await expect(db.user.update({ where: { id: bUser.id }, data: { name: 'hacked' } })).rejects.toThrow();
      expect((await db.user.updateMany({ data: { email: 'a@a' } })).count).toBe(1);
      await expect(db.user.delete({ where: { id: bUser.id } })).rejects.toThrow();
      expect((await db.user.deleteMany({ where: { name: 'Priya' } })).count).toBe(0);
    });
    const priya = await base.user.findUnique({ where: { id: bUser.id } });
    expect(priya).toMatchObject({ name: 'Priya', email: null });
  });

  it('gap 6: upsert on another tenant’s id creates in the current tenant instead', async () => {
    const row = await as('A', () =>
      db.user.upsert({ where: { id: bUser.id }, create: { name: 'New A' } as any, update: { name: 'hacked' } }),
    );
    expect(row.tenantId).toBe('A');
    expect(await names('B')).toEqual(['Priya']);
  });

  it('gap 7: an update cannot move a row to another tenant', async () => {
    await as('A', async () => {
      await expect(db.user.updateMany({ data: { tenantId: 'B' } })).rejects.toThrow(/Refusing/);
    });
    expect(await names('A')).toEqual(['Rahul']);
  });

  it('gap 8: nested creates get the tenant; nested connect/connectOrCreate to another tenant is refused', async () => {
    await as('A', async () => {
      const u = await db.user.create({
        data: { name: 'Amit', posts: { create: [{ title: 'hello' }] } } as any,
        include: { posts: true },
      });
      expect(u.posts[0]!.tenantId).toBe('A');

      await expect(
        db.post.create({ data: { title: 'steal', author: { connect: { id: bUser.id } } } as any }),
      ).rejects.toThrow(/another tenant|not found/i);

      await expect(
        db.user.update({ where: { id: u.id }, data: { posts: { connect: { id: bPost.id } } } }),
      ).rejects.toThrow(/another tenant|not found/i);

      await expect(
        db.post.create({
          data: {
            title: 'x',
            author: { connectOrCreate: { where: { id: bUser.id }, create: { name: 'dup' } } },
          } as any,
        }),
      ).rejects.toThrow(/another tenant|not found/i);
    });
    const bPostNow = await base.post.findUnique({ where: { id: bPost.id } });
    expect(bPostNow!.authorId).toBe(bUser.id);
  });

  it('gap 9: interactive $transaction is scoped too', async () => {
    const seen = await as('A', () => db.$transaction(async (tx) => (await tx.user.findMany()).map((u) => u.name)));
    expect(seen).toEqual(['Rahul']);
  });
});

describe('safety and global tables', () => {
  it('queries without a tenant context throw (fail closed)', async () => {
    await expect(db.user.findMany()).rejects.toThrow(/without a tenant context/);
  });

  it('models without the tenantId field are global: no filter, no context needed', async () => {
    await db.country.create({ data: { name: 'India' } });
    expect(await db.country.count()).toBe(1);
    expect(await as('A', () => db.country.count())).toBe(1);
  });

  it('control-layer tables of tenant-storage-prisma (e.g. AuditLog) are never scoped, even with a tenantId column', async () => {
    await base.auditLog.deleteMany();
    await base.auditLog.create({ data: { tenantId: 'B', action: 'tenant.created' } });
    expect(await db.auditLog.count()).toBe(1); // no context needed, no filter
    expect(await as('A', () => db.auditLog.count())).toBe(1);
  });

  it('useTenantPrisma(prisma) returns the same scoped client (cached)', async () => {
    const first = await as('A', async () => useTenantPrisma(base));
    const second = await as('B', async () => useTenantPrisma(base));
    expect(first).toBe(second);
    expect((await as('B', () => second.user.findMany())).map((u) => u.name)).toEqual(['Priya']);
  });

  it('rejects a client where no model has the tenant field (typo protection)', () => {
    expect(() => createTenantIdClient(base, { field: 'tenantID' })).toThrow(/no model has a "tenantID" field/);
  });
});

describe('deleteTenant({ deleteData: true })', () => {
  it('deletes the tenant’s rows in every scoped model, children first', async () => {
    const scoped = createTenantIdClient(base); // registers a data cleaner
    const cleaner = getTenantDataCleaners().at(-1)!;
    await base.country.create({ data: { name: 'Japan' } });
    await base.auditLog.deleteMany();
    await base.auditLog.create({ data: { tenantId: 'B', action: 'tenant.created' } });
    const deleted = await as('B', async () =>
      cleaner({ id: 'B', slug: 'b', name: 'B', strategy: 'tenantId', status: 'active', config: {} }),
    );
    expect(deleted).toBe(2); // Priya + her post (post deleted first: FK)
    expect(await names('B')).toEqual([]);
    expect(await names('A')).toEqual(['Rahul']);
    expect(await base.country.count()).toBe(1); // global table untouched
    expect(await base.auditLog.count({ where: { tenantId: 'B' } })).toBe(1); // control table untouched
    void scoped;
  });

});

// Prisma 7's runtime data model drops `relationFromFields`, so the FK direction is unknown.
// `prisma7Like()` is the same client with that metadata removed. Every case runs both ways.
function prisma7Like(): PrismaClient {
  const real = (base as any)._runtimeDataModel;
  const trimmed = {
    ...real,
    models: Object.fromEntries(
      Object.entries(real.models as Record<string, { fields: any[] }>).map(([name, m]) => [
        name,
        { ...m, fields: m.fields.map(({ relationFromFields: _f, relationToFields: _t, ...f }) => f) },
      ]),
    ),
  };
  return new Proxy(base, {
    get(target, prop) {
      if (prop === '_runtimeDataModel') return trimmed;
      const value = Reflect.get(target, prop, target);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
}

const tenantB = { id: 'B', slug: 'b', name: 'B', strategy: 'tenantId' as const, status: 'active' as const, config: {} };

describe.each([
  { mode: 'with foreign-key info (Prisma 5/6)', client: () => base },
  { mode: 'without foreign-key info (Prisma 7)', client: prisma7Like },
])('deleteData $mode', ({ client }) => {
  const cleanerFor = () => {
    createTenantIdClient(client()); // registers a data cleaner
    return getTenantDataCleaners().at(-1)!;
  };

  it('deletes user + post (child first)', async () => {
    const deleted = await as('B', async () => cleanerFor()(tenantB));
    expect(deleted).toBe(2);
    expect(await names('B')).toEqual([]);
    expect(await names('A')).toEqual(['Rahul']);
  });

  it('deletes 3 levels (comment → post → user) and a self-relation (manager)', async () => {
    const boss = await base.user.create({ data: { tenantId: 'B', name: 'Boss' } });
    await base.user.update({ where: { id: bUser.id }, data: { managerId: boss.id } });
    await base.comment.create({ data: { tenantId: 'B', text: 'c1', postId: bPost.id } });
    await base.comment.create({ data: { tenantId: 'B', text: 'c2', postId: bPost.id } });
    // tenant A has the same shape — it must stay
    const aUser = await base.user.findFirstOrThrow({ where: { tenantId: 'A' } });
    const aPost = await base.post.create({ data: { tenantId: 'A', title: 'A post', authorId: aUser.id } });
    await base.comment.create({ data: { tenantId: 'A', text: 'a1', postId: aPost.id } });

    const deleted = await as('B', async () => cleanerFor()(tenantB));
    expect(deleted).toBe(5); // 2 users + 1 post + 2 comments
    expect(await base.user.count({ where: { tenantId: 'B' } })).toBe(0);
    expect(await base.post.count({ where: { tenantId: 'B' } })).toBe(0);
    expect(await base.comment.count({ where: { tenantId: 'B' } })).toBe(0);
    expect(await base.user.count({ where: { tenantId: 'A' } })).toBe(1);
    expect(await base.post.count({ where: { tenantId: 'A' } })).toBe(1);
    expect(await base.comment.count({ where: { tenantId: 'A' } })).toBe(1);
  });

  it('returns 0 when the tenant has no rows', async () => {
    const empty = { ...tenantB, id: 'EMPTY', slug: 'empty' };
    const deleted = await as('EMPTY', async () => cleanerFor()(empty));
    expect(deleted).toBe(0);
    expect(await base.user.count()).toBe(2);
  });

  it('throws the foreign-key error (no endless loop) when a global table still points to a tenant row', async () => {
    await base.badge.create({ data: { label: 'gold', userId: bUser.id } });
    const err = await as('B', async () => cleanerFor()(tenantB)).then(() => null, (e: any) => e);
    expect(err?.code).toBe('P2003');
    expect(await base.user.count({ where: { tenantId: 'B' } })).toBe(1); // Priya stays: the badge points to her
    expect(await names('A')).toEqual(['Rahul']);
  });
});
