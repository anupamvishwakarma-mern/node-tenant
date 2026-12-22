/**
 * Relations must never cross tenants (real Prisma client, SQLite, test/schema.prisma).
 * Badge is a GLOBAL model (no tenantId) that points to a tenant's User.
 */
import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { TenantContextManager } from '@node-tenant/tenant-core';
import { PrismaClient } from '../../test/generated/index.js';
import { createTenantIdClient } from '../index.js';
import { readRelations } from '../relations.js';

const base = new PrismaClient();
const db = createTenantIdClient(base, { deleteWithTenant: false }) as any;
const as = <T>(id: string, fn: () => Promise<T>) =>
  TenantContextManager.run({ id, slug: id, strategy: 'tenantId', config: {} }, async () => await fn());

let mine: { id: string };
let theirs: { id: string };
const clean = async () => {
  await base.badge.deleteMany();
  await base.comment.deleteMany();
  await base.post.deleteMany();
  await base.user.updateMany({ data: { managerId: null } });
  await base.user.deleteMany();
};

beforeEach(async () => {
  await clean();
  mine = await base.user.create({ data: { tenantId: 'A', name: 'Rahul' } });
  theirs = await base.user.create({ data: { tenantId: 'B', name: 'Priya', email: 'priya@b.com' } });
});
afterAll(async () => {
  await clean();
  await base.$disconnect();
});

const nameOf = async (id: string) => (await base.user.findUnique({ where: { id } }))?.name;

describe('foreign keys written as plain columns', () => {
  it('create, createMany, update, updateMany and upsert refuse another tenant’s id', async () => {
    const post = await base.post.create({ data: { tenantId: 'A', title: 'p', authorId: mine.id } });
    await as('A', async () => {
      const bad = /belongs to another tenant/;
      await expect(db.post.create({ data: { title: 'x', authorId: theirs.id }, include: { author: true } })).rejects.toThrow(bad);
      await expect(db.post.createMany({ data: [{ title: 'ok', authorId: mine.id }, { title: 'x', authorId: theirs.id }] })).rejects.toThrow(bad);
      await expect(db.post.update({ where: { id: post.id }, data: { authorId: theirs.id } })).rejects.toThrow(bad);
      await expect(db.post.update({ where: { id: post.id }, data: { authorId: { set: theirs.id } } })).rejects.toThrow(bad);
      await expect(db.user.updateMany({ data: { managerId: theirs.id } })).rejects.toThrow(bad);
      await expect(
        db.user.upsert({ where: { id: mine.id }, create: { name: 'n' }, update: { managerId: theirs.id } }),
      ).rejects.toThrow(bad);
      await expect(
        db.user.create({ data: { name: 'n', posts: { create: { title: 't', comments: { create: { text: 'c' } } } }, reports: { create: { name: 'r', managerId: theirs.id } } } }),
      ).rejects.toThrow();
    });
    expect(await base.post.count()).toBe(1);
  });

  it('own ids, null, and parent + child in one createMany still work', async () => {
    await as('A', async () => {
      expect((await db.post.create({ data: { title: 'x', authorId: mine.id }, include: { author: true } })).author.name).toBe('Rahul');
      await db.user.createMany({ data: [{ id: 'boss', name: 'Boss' }, { id: 'dev', name: 'Dev', managerId: 'boss' }] });
      expect((await db.user.update({ where: { id: 'dev' }, data: { managerId: null } })).managerId).toBeNull();
    });
  });

  it('an unknown id is a normal foreign-key error', async () => {
    const err = await as('A', () => db.post.create({ data: { title: 'x', authorId: 'nobody' } })).catch((e: any) => e);
    expect((err as any).code).toBe('P2003');
  });
});

describe('reading through relations', () => {
  it('a link to another tenant that already exists in the data is returned as null', async () => {
    await base.post.create({ data: { tenantId: 'A', title: 'old bad row', authorId: theirs.id } });
    await as('A', async () => {
      expect((await db.post.findMany({ include: { author: true } }))[0].author).toBeNull();
      expect((await db.post.findFirst({ select: { title: true, author: { select: { name: true } } } }))).toEqual({ title: 'old bad row', author: null });
    });
  });

  it('a global model shows only the current tenant’s related rows', async () => {
    await base.badge.create({ data: { label: 'b', userId: theirs.id } });
    await base.badge.create({ data: { label: 'a', userId: mine.id } });
    await as('A', async () => {
      const rows = await db.badge.findMany({ include: { user: true }, orderBy: { label: 'asc' } });
      expect(rows.map((r: any) => [r.label, r.user?.name ?? null])).toEqual([['a', 'Rahul'], ['b', null]]);
      // the helper column is not left in the result
      expect((await db.badge.findMany({ select: { user: { select: { name: true } } }, where: { label: 'a' } }))).toEqual([{ user: { name: 'Rahul' } }]);
      // a filter must not answer questions about other tenants
      expect(await db.badge.count({ where: { user: { email: 'priya@b.com' } } })).toBe(0);
      expect(await db.badge.count({ where: { user: { is: { name: 'Rahul' } } } })).toBe(1);
      // fluent API
      const b = await base.badge.findFirstOrThrow({ where: { label: 'b' } });
      expect(await db.badge.findUnique({ where: { id: b.id } }).user()).toBeNull();
      const a = await base.badge.findFirstOrThrow({ where: { label: 'a' } });
      expect((await db.badge.findUnique({ where: { id: a.id } }).user()).name).toBe('Rahul');
    });
  });

  it('a global model without relations in the query needs no tenant; with one it throws', async () => {
    await base.badge.create({ data: { label: 'b', userId: theirs.id } });
    expect(await db.badge.count()).toBe(1);
    expect((await db.badge.findMany())[0].label).toBe('b');
    await expect(db.badge.findMany({ include: { user: true } })).rejects.toThrow(/without a tenant context/);
  });

  it('_count and nested lists stay in the tenant', async () => {
    await base.post.create({ data: { tenantId: 'A', title: 'a', authorId: mine.id } });
    await base.post.create({ data: { tenantId: 'B', title: 'b', authorId: mine.id } }); // bad old row
    await as('A', async () => {
      const u = await db.user.findUnique({ where: { id: mine.id }, include: { posts: true, _count: true } });
      expect(u.posts.map((p: any) => p.title)).toEqual(['a']);
      expect(u._count.posts).toBe(1);
      expect((await db.user.findUnique({ where: { id: mine.id }, select: { _count: { select: { posts: true } } } }))._count.posts).toBe(1);
    });
  });
});

describe('writing through a global model', () => {
  it('nested create gets the current tenant; another tenant is refused', async () => {
    await as('A', async () => {
      const b = await db.badge.create({ data: { label: 'n', user: { create: { name: 'new' } } }, include: { user: true } });
      expect(b.user.tenantId).toBe('A');
      await expect(db.badge.create({ data: { label: 'n', user: { create: { name: 'new', tenantId: 'B' } } } })).rejects.toThrow(/Refusing/);
      await expect(db.badge.create({ data: { label: 'n', userId: theirs.id } })).rejects.toThrow(/another tenant/);
      await expect(db.badge.create({ data: { label: 'n', user: { connect: { id: theirs.id } } } })).rejects.toThrow(/another tenant/);
    });
    await expect(db.badge.create({ data: { label: 'n', user: { create: { name: 'x' } } } })).rejects.toThrow(/without a tenant context/);
  });

  it('nested update and upsert never change another tenant’s row', async () => {
    const b = await base.badge.create({ data: { label: 'b', userId: theirs.id } });
    await as('A', async () => {
      await expect(db.badge.update({ where: { id: b.id }, data: { user: { update: { name: 'HACKED' } } } })).rejects.toThrow();
      await expect(db.badge.update({ where: { id: b.id }, data: { user: { update: { where: { id: theirs.id }, data: { name: 'HACKED' } } } } })).rejects.toThrow();
      await db.badge.update({ where: { id: b.id }, data: { user: { upsert: { create: { name: 'own' }, update: { name: 'HACKED' } } } } }).catch(() => undefined);
    });
    expect(await nameOf(theirs.id)).toBe('Priya');
    const own = await base.badge.create({ data: { label: 'a', userId: mine.id } });
    await as('A', () => db.badge.update({ where: { id: own.id }, data: { user: { update: { name: 'Rahul 2' } } } }));
    expect(await nameOf(mine.id)).toBe('Rahul 2');
  });

  it('nested writes through an old bad link never change another tenant’s row', async () => {
    const p = await base.post.create({ data: { tenantId: 'A', title: 'bad', authorId: theirs.id } });
    const q = await base.post.create({ data: { tenantId: 'B', title: 'b post', authorId: mine.id } });
    await as('A', async () => {
      await expect(db.post.update({ where: { id: p.id }, data: { author: { update: { name: 'HACKED' } } } })).rejects.toThrow();
      await db.user.update({ where: { id: mine.id }, data: { posts: { updateMany: { where: {}, data: { title: 'HACKED' } } } } });
      await db.user.update({ where: { id: mine.id }, data: { posts: { deleteMany: {} } } });
      await expect(db.user.update({ where: { id: mine.id }, data: { posts: { delete: { id: q.id } } } })).rejects.toThrow();
    });
    expect(await nameOf(theirs.id)).toBe('Priya');
    expect((await base.post.findUnique({ where: { id: q.id } }))?.title).toBe('b post');
  });
});

describe('interactive transactions', () => {
  it('connect, connectOrCreate and plain ids see rows created earlier in the same transaction', async () => {
    const titles = await as('A', () =>
      db.$transaction(async (tx: any) => {
        const u = await tx.user.create({ data: { name: 'tx' } });
        await tx.post.create({ data: { title: 'connect', author: { connect: { id: u.id } } } });
        await tx.post.create({ data: { title: 'orCreate', author: { connectOrCreate: { where: { id: u.id }, create: { name: 'no' } } } } });
        await tx.post.create({ data: { title: 'plain', authorId: u.id } });
        return (await tx.post.findMany({ orderBy: { title: 'asc' }, include: { author: true } })).map((p: any) => `${p.title}:${p.author.name}`);
      }),
    );
    expect(titles).toEqual(['connect:tx', 'orCreate:tx', 'plain:tx']);
  });

  it('still refuses another tenant’s row, and rolls everything back', async () => {
    await expect(
      as('A', () =>
        db.$transaction(async (tx: any) => {
          await tx.user.create({ data: { name: 'tx' } });
          await tx.post.create({ data: { title: 'x', author: { connect: { id: theirs.id } } } });
        }),
      ),
    ).rejects.toThrow(/another tenant/);
    expect(await base.user.count({ where: { name: 'tx' } })).toBe(0);
  });
});

describe('readRelations()', () => {
  const f = (name: string, type: string) => ({ name, kind: 'object', type });
  it('reads compound keys, several lines and comments from the schema text', () => {
    const inlineSchema = `
      // model Fake { x Post @relation(fields: [no], references: [no]) }
      model Post {
        url      String @default("https://x.y") // author User @relation(fields: [bad], references: [bad])
        tenantId String
        authorId String
        author   User?  @relation("PostAuthor", fields: [tenantId, authorId],
                          references: [tenantId, id], onDelete: Cascade)
      }
      model User {
        posts Post[] @relation("PostAuthor")
      }`;
    const r = readRelations({ _engineConfig: { inlineSchema } }, { Post: { fields: [f('author', 'User')] }, User: { fields: [f('posts', 'Post')] } });
    expect(r.get('Post')!.get('author')).toMatchObject({ isList: false, from: ['tenantId', 'authorId'], to: ['tenantId', 'id'] });
    expect(r.get('User')!.get('posts')).toMatchObject({ isList: true, from: [] });
  });
  it('skips a composite type (MongoDB), and reads a schema with a view', () => {
    const inlineSchema = `type Address {
        city String
      }
      view Report {
        id Int @id
        user User @relation(fields: [userId], references: [id])
        userId String
      }
      model User {
        id String @id
        address Address
        reports Report[]
      }`;
    const client = { _engineConfig: { inlineSchema }, _runtimeDataModel: { types: { Address: {} } } };
    const r = readRelations(client, { User: { fields: [f('address', 'Address'), f('reports', 'Report')] }, Report: { fields: [f('user', 'User')] } });
    expect([...r.get('User')!.keys()]).toEqual(['reports']);
    expect(r.get('Report')!.get('user')).toMatchObject({ from: ['userId'], to: ['id'] });
  });
  it('throws when a relation cannot be read (fail closed)', () => {
    expect(() => readRelations({}, { Post: { fields: [f('author', 'User')] } })).toThrow(/Could not read the relation Post.author/);
  });
});
