/**
 * Unusual relations: the tenant itself is a relation, compound keys, one-to-one, quoted relation names.
 * Real Prisma client, SQLite, test/shapes.prisma. Tenant, Locker, Label, Badge and Country have no tenantId.
 */
import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { TenantContextManager } from '@node-tenant/tenant-core';
import { PrismaClient } from '../../test/generated-shapes/index.js';
import { createTenantIdClient } from '../index.js';

const queries: string[] = [];
const base = new PrismaClient({ log: [{ emit: 'event', level: 'query' }] }) as any;
base.$on('query', (e: { query: string }) => queries.push(e.query));
const db = createTenantIdClient(base, { deleteWithTenant: false }) as any;
const as = <T>(id: string, fn: () => Promise<T>) =>
  TenantContextManager.run({ id, slug: id, strategy: 'tenantId', config: {} }, async () => await fn());
const A = <T>(fn: () => Promise<T>) => as('A', fn);

const TABLES = ['note', 'account', 'tenant', 'weird', 'post', 'tag', 'label', 'badge', 'profile', 'line', 'booking', 'seat'];
const clean = async () => {
  for (const t of TABLES) await base[t].deleteMany();
  await base.doc.updateMany({ data: { parentNo: null } });
  await base.doc.deleteMany();
  await base.user.updateMany({ data: { managerId: null } });
  for (const t of ['user', 'locker', 'country']) await base[t].deleteMany();
};
let account: any;
beforeEach(async () => {
  await clean();
  await base.tenant.createMany({ data: [{ id: 'A', name: 'Acme' }, { id: 'B', name: 'Globex' }] });
  await base.user.createMany({
    data: [
      { id: 'a1', tenantId: 'A', name: 'Rahul', email: 'r@a', salary: 10 },
      { id: 'a2', tenantId: 'A', name: 'Asha', salary: 70 },
      { id: 'b1', tenantId: 'B', name: 'Priya', email: 'p@b', salary: 55 },
    ],
  });
  account = await base.account.create({ data: { tenantId: 'A', name: 'main' } });
});
afterAll(async () => {
  await clean();
  await base.$disconnect();
});

describe('the tenant is a relation: tenant Tenant @relation(fields: [tenantId], …)', () => {
  const tenantOf = async () => (await base.account.findUnique({ where: { id: account.id } })).tenantId;

  it('a row cannot move to another tenant through that relation', async () => {
    const where = { id: account.id };
    await base.note.create({ data: { id: 1, tenantId: 'A', text: 'n', accountId: account.id } });
    const attempts = [
      { connect: { id: 'B' } },
      { create: { id: 'C', name: 'new' } },
      { connectOrCreate: { where: { id: 'B' }, create: { id: 'B', name: 'x' } } },
      { connect: { id: 'A' }, create: { id: 'C', name: 'new' } },
    ];
    await A(async () => {
      for (const tenant of attempts) {
        await expect(db.account.update({ where, data: { tenant } })).rejects.toThrow(/Refusing/);
        await expect(db.note.update({ where: { id: 1 }, data: { account: { update: { tenant } } } })).rejects.toThrow(/Refusing/);
        await expect(db.account.create({ data: { name: 'x', tenant } })).rejects.toThrow(/Refusing/);
      }
      await expect(db.tenant.update({ where: { id: 'B' }, data: { accounts: { connect: where } } })).rejects.toThrow(/not the current tenant/);
      await expect(db.tenant.update({ where: { id: 'B' }, data: { accounts: { create: { name: 'x' } } } })).rejects.toThrow(/not the current tenant/);
      await expect(db.tenant.create({ data: { id: 'C', name: 'x', accounts: { create: { name: 'x' } } } })).rejects.toThrow(/not the current tenant/);
      await expect(db.tenant.update({ where: { id: 'A' }, data: { accounts: { create: { name: 'x', tenantId: 'B' } } } })).rejects.toThrow(/Refusing/);
    });
    expect(await tenantOf()).toBe('A');
    expect(await base.account.count()).toBe(1);
  });

  it('ordinary writes work, also from the tenant side', async () => {
    await A(async () => {
      await db.account.update({ where: { id: account.id }, data: { name: 'renamed', tenant: { connect: { id: 'A' } } } });
      await db.account.create({ data: { name: 'plain' } });
      await db.account.create({ data: { name: 'relation', tenant: { connect: { id: 'A' } } } });
      await db.account.create({ data: { name: 'nested', notes: { create: [{ text: 'n' }] } } });
      await db.tenant.update({ where: { id: 'A' }, data: { accounts: { create: { name: 'from tenant' } } } });
      await db.tenant.update({ where: { id: 'A' }, data: { accounts: { createMany: { data: [{ name: 'many' }] } } } });
      expect((await db.account.findMany({ orderBy: { id: 'asc' } })).map((a: any) => a.name)).toEqual(['renamed', 'plain', 'relation', 'nested', 'from tenant', 'many']);
      expect(await db.note.count()).toBe(1);
      expect(((await db.tenant.update({ where: { id: 'A' }, data: { name: 'Acme 2' } })) as any).name).toBe('Acme 2');
    });
  });
});

describe('foreign keys', () => {
  it('are checked when the relation has a name with brackets', async () => {
    await expect(A(() => db.weird.create({ data: { ownerId: 'b1' } }))).rejects.toThrow(/another tenant/);
    expect(((await A(() => db.weird.create({ data: { ownerId: 'a1' } }))) as any).tenantId).toBe('A');
  });

  it('a partly written compound key is checked with the rest of the row', async () => {
    await base.seat.createMany({ data: [
      { tenantId: 'A', room: 'r1', num: 1 }, { tenantId: 'A', room: 'r9', num: 5 }, { tenantId: 'A', room: 'r1', num: 2 },
      { tenantId: 'B', room: 'r1', num: 5 }, { tenantId: 'B', room: 'r9', num: 2 },
    ] });
    const b = await base.booking.create({ data: { tenantId: 'A', room: 'r1', num: 1 } });
    await A(async () => {
      await expect(db.booking.update({ where: { id: b.id }, data: { num: 5 } })).rejects.toThrow(/another tenant/);
      await expect(db.booking.updateMany({ data: { num: 5 } })).rejects.toThrow(/another tenant/);
      expect((await db.booking.update({ where: { id: b.id }, data: { num: 2 } })).num).toBe(2);
      expect((await db.booking.update({ where: { id: b.id }, data: { num: null } })).num).toBe(null);
    });
  });

  it('a number operation on a foreign key is refused with a clear message', async () => {
    const note = await base.note.create({ data: { tenantId: 'A', text: 'n', accountId: account.id } });
    await expect(A(() => db.note.update({ where: { id: note.id }, data: { accountId: { increment: 1 } } }))).rejects.toThrow(/Refusing to calculate/);
  });

  it('compound keys with the tenant: normal code works, and createMany stays fast', async () => {
    await A(async () => {
      await db.doc.create({ data: { no: 1, title: 'd', lines: { create: [{ text: 'l1' }, { text: 'l2' }] } } });
      await db.line.create({ data: { text: 'l3', doc: { connect: { tenantId_no: { tenantId: 'A', no: 1 } } } } });
      const theirs = { where: { tenantId_no: { tenantId: 'B', no: 1 } } };
      await expect(db.doc.findUnique(theirs)).rejects.toThrow(/Refusing a filter/);
      await expect(db.doc.upsert({ ...theirs, create: { no: 9, title: 'x' }, update: {} })).rejects.toThrow(/Refusing a filter/);
      expect((await db.doc.findUnique({ where: { tenantId_no: { tenantId: 'A', no: 1 } } })).title).toBe('d');
      queries.length = 0;
      await db.line.createMany({ data: Array.from({ length: 200 }, (_, i) => ({ text: `m${i}`, docNo: 1 })) });
      expect(queries.length).toBeLessThan(10);
      expect(await db.line.count()).toBe(203);
    });
    expect(await base.line.count({ where: { tenantId: 'A' } })).toBe(203);
  });

  it('many different ids are checked in parts', async () => {
    await base.user.createMany({ data: Array.from({ length: 4500 }, (_, i) => ({ id: `u${i}`, tenantId: i === 4400 ? 'B' : 'A', name: 'u' })) });
    const posts = Array.from({ length: 4500 }, (_, i) => ({ title: 't', authorId: `u${i}` }));
    await A(async () => {
      await expect(db.post.createMany({ data: posts })).rejects.toThrow(/another tenant/);
      expect((await db.post.createMany({ data: posts.filter((_, i) => i !== 4400) })).count).toBe(4499);
    });
  }, 60_000);
});

describe('one-to-one relations to a shared table', () => {
  it('a link that belongs to another tenant cannot be taken over', async () => {
    const locker = await base.locker.create({ data: { code: 'L1' } });
    const free = await base.locker.create({ data: { code: 'L2' } });
    await base.user.update({ where: { id: 'b1' }, data: { lockerId: locker.id } });
    await A(async () => {
      const where = { id: locker.id };
      await expect(db.user.update({ where: { id: 'a1' }, data: { locker: { connect: where } } })).rejects.toThrow(/already uses it/);
      await expect(db.user.update({ where: { id: 'a1' }, data: { locker: { connectOrCreate: { where, create: { code: 'x' } } } } })).rejects.toThrow(/already uses it/);
      await expect(db.locker.update({ where, data: { user: { connect: { id: 'a1' } } } })).rejects.toThrow(/already uses it/);
      await expect(db.locker.update({ where, data: { user: { create: { name: 'x' } } } })).rejects.toThrow(/already uses it/);
      await db.user.update({ where: { id: 'a1' }, data: { locker: { connect: { id: free.id } } } });
      await db.locker.update({ where: { id: free.id }, data: { user: { connect: { id: 'a2' } } } }); // both rows are its own
      await db.locker.create({ data: { code: 'L3', user: { create: { name: 'new' } } } });
    });
    expect((await base.user.findUnique({ where: { id: 'b1' } })).lockerId).toBe(locker.id);
    expect((await base.user.findUnique({ where: { id: 'a2' } })).lockerId).toBe(free.id);
  });
});

describe('reads say nothing about other tenants', () => {
  it('the fluent API does not pass through another tenant’s row', async () => {
    const us = await base.country.create({ data: { name: 'US' } });
    await base.user.updateMany({ data: { countryId: us.id } });
    const theirs = await base.badge.create({ data: { label: 'x', userId: 'b1' } });
    const mine = await base.badge.create({ data: { label: 'y', userId: 'a1' } });
    await A(async () => {
      expect(await db.badge.findUnique({ where: { id: theirs.id } }).user().country()).toBeNull();
      expect(await db.badge.findUnique({ where: { id: theirs.id } }).user().badges()).toBeNull();
      expect((await db.badge.findUnique({ where: { id: mine.id } }).user().country()).name).toBe('US');
      expect(await db.badge.findUnique({ where: { id: mine.id } }).user().badges()).toHaveLength(1);
    });
  });

  it('filters inside nested writes', async () => {
    const c = await base.country.create({ data: { name: 'US' } });
    const badge = await base.badge.create({ data: { label: 'x', userId: 'b1', countryId: c.id } });
    const guess = (email: string) => ({ where: { id: c.id }, data: { badges: { update: { where: { id: badge.id, user: { email } }, data: { label: 'hit' } } } } });
    await expect(db.country.update(guess('p@b'))).rejects.toThrow(/without a tenant context/);
    await expect(A(() => db.country.update(guess('p@b')))).rejects.toThrow();
    expect((await base.badge.findUnique({ where: { id: badge.id } })).label).toBe('x');
  });

  it('sorting, cursors, and filters through an old bad link', async () => {
    await base.badge.create({ data: { label: 'x', userId: 'b1' } });
    await expect(A(() => db.badge.findMany({ orderBy: { user: { salary: 'desc' } } }))).rejects.toThrow(/Refusing to sort/);
    await expect(A(() => db.country.findMany({ orderBy: [{ users: { _count: 'desc' } }] }))).rejects.toThrow(/Refusing to sort/);
    await base.post.create({ data: { tenantId: 'A', title: 'old', authorId: 'b1' } });
    await base.post.create({ data: { tenantId: 'A', title: 'good', authorId: 'a1' } });
    await A(async () => {
      expect(await db.post.count({ where: { author: { email: 'p@b' } } })).toBe(0);
      expect(await db.post.count({ where: { author: { is: { email: 'r@a' } } } })).toBe(1);
      expect((await db.post.findMany({ orderBy: { author: { name: 'asc' } } })).length).toBe(2);
      const page = { orderBy: [{ salary: 'asc' }, { id: 'desc' }] };
      expect(await db.user.findMany({ ...page, cursor: { id: 'b1' } })).toEqual([]);
      expect(await db.user.count({ ...page, cursor: { id: 'b1' } })).toBe(0);
      expect((await db.user.findMany({ ...page, cursor: { id: 'a1' }, skip: 1, take: 5 })).map((u: any) => u.id)).toEqual(['a2']);
    });
  });
});

it('a computed field that needs the tenant column still works, and the column stays hidden', async () => {
  const ext = createTenantIdClient(
    base.$extends({ result: { user: { label: { needs: { name: true, tenantId: true }, compute: (u: any) => `${u.name}/${u.tenantId}` } } } }),
    { deleteWithTenant: false },
  ) as any;
  await base.post.create({ data: { tenantId: 'A', title: 'p', authorId: 'a1' } });
  await A(async () => {
    expect((await ext.post.findFirst({ select: { author: { select: { label: true } } } })).author.label).toBe('Rahul/A');
    const author = (await db.post.findFirst({ select: { author: { select: { name: true } } } })).author;
    expect(Object.keys(author)).toEqual(['name']);
    expect(JSON.stringify(author)).toBe('{"name":"Rahul"}');
  });
});
