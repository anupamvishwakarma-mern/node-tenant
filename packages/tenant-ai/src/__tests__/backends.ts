/**
 * Real-database backends for the security suite. Also imported by the provider adapter
 * subpaths (/openai, /anthropic, /gemini, /mcp) so every provider runs the SAME
 * suite end to end against a real database.
 *
 * Models are PLAIN (no tenantIdPlugin, no tenant-prisma extension): the gateway's own
 * scoping is the only guard under test.
 */
import mongoose, { Schema } from 'mongoose';
import { PrismaClient as SqliteClient } from '../../test/generated/index.js';
import { PrismaClient as PgClient } from '../../test/generated-pg/index.js';
import { PrismaClient as MysqlClient } from '../../test/generated-mysql/index.js';
import { PrismaClient as MssqlClient } from '../../test/generated-mssql/index.js';
// @ts-expect-error — plain .mjs helper shared with the pretest script
import { aiTestUrls } from '../../test/db-urls.mjs';
import type { Backend, SeedRow } from './helpers.js';
import { createMongooseKnowledgeStore, createPrismaKnowledgeStore } from '../knowledge.js';

export const MONGO_URI = process.env['TENANT_TEST_MONGO_URI'];

/** Prisma targets: SQLite always, the others when their env var is set (docker-compose.test.yml). */
export function prismaTargets(): Array<{ name: string; create: () => PrismaLike }> {
  const urls = aiTestUrls() as Partial<Record<'pg' | 'mysql' | 'mssql', string>>;
  const out: Array<{ name: string; create: () => PrismaLike }> = [{ name: 'prisma-sqlite', create: () => new SqliteClient() as unknown as PrismaLike }];
  if (urls.pg) out.push({ name: 'prisma-postgres', create: () => new PgClient({ datasources: { db: { url: urls.pg! } } }) as unknown as PrismaLike });
  if (urls.mysql) out.push({ name: 'prisma-mysql', create: () => new MysqlClient({ datasources: { db: { url: urls.mysql! } } }) as unknown as PrismaLike });
  if (urls.mssql) out.push({ name: 'prisma-sqlserver', create: () => new MssqlClient({ datasources: { db: { url: urls.mssql! } } }) as unknown as PrismaLike });
  return out;
}

/** The parts of the generated clients the tests use (all four share the same models). */
export type PrismaLike = SqliteClient;

export function makePrismaBackend(prisma: PrismaLike, name: string): () => Promise<Backend> {
  return async () => {
    await prisma.knowledgeChunk.deleteMany();
    await prisma.orderItem.deleteMany();
    await prisma.order.deleteMany();
    await prisma.product.deleteMany();
    await prisma.user.deleteMany();
    return {
      name,
      models: [prisma.user, prisma.order, prisma.product, prisma.orderItem],
      globalModel: prisma.country,
      async seed(tenantId: string, rows: SeedRow) {
        const users = [];
        for (const u of rows.users) users.push((await prisma.user.create({ data: { tenantId, ...u } })).id);
        const products = [];
        for (const p of rows.products) products.push((await prisma.product.create({ data: { tenantId, ...p } })).id);
        const orders = [];
        for (const o of rows.orders) {
          orders.push((await prisma.order.create({ data: { tenantId, amount: o.amount, status: o.status, createdAt: o.createdAt, userId: users[o.user]! } })).id);
        }
        const items = [];
        for (const i of rows.items) {
          items.push((await prisma.orderItem.create({ data: { tenantId, qty: i.qty, orderId: orders[i.order]!, productId: products[i.product]! } })).id);
        }
        return { users, products, orders, items };
      },
      async insertOrder(tenantId, userId, amount) {
        return (await prisma.order.create({ data: { tenantId, userId, amount, status: 'paid' } })).id;
      },
      orderUserField: 'userId',
      knowledge: createPrismaKnowledgeStore(prisma.knowledgeChunk),
      countAllUsers: () => prisma.user.count(),
      close: () => prisma.$disconnect(),
    };
  };
}

const ObjectId = Schema.Types.ObjectId;

export async function connectMongoose() {
  const conn = mongoose.createConnection(MONGO_URI!, { dbName: `nt_ai_test_${Date.now()}_${Math.floor(Math.random() * 1e6)}` });
  await conn.asPromise();
  const User = conn.model(
    'User',
    new Schema({
      tenantId: { type: String, required: true, index: true },
      name: String,
      email: String,
      age: Number,
      phone: String,
      passwordHash: String,
      apiKey: String,
      createdAt: { type: Date, default: Date.now },
    }),
  );
  const Order = conn.model(
    'Order',
    new Schema({ tenantId: { type: String, required: true }, amount: Number, status: String, createdAt: Date, user: { type: ObjectId, ref: 'User' } }),
  );
  const Product = conn.model('Product', new Schema({ tenantId: { type: String, required: true }, name: String, price: Number, notes: String }));
  const OrderItem = conn.model(
    'OrderItem',
    new Schema({ tenantId: { type: String, required: true }, qty: Number, order: { type: ObjectId, ref: 'Order' }, product: { type: ObjectId, ref: 'Product' } }),
  );
  const Country = conn.model('Country', new Schema({ name: String }));
  const KnowledgeChunk = conn.model(
    'KnowledgeChunk',
    new Schema({
      tenantId: { type: String, required: true, index: true },
      source: String,
      permission: String,
      tags: [String],
      text: String,
      vector: [Number],
      createdAt: { type: Date, default: Date.now },
    }),
  );
  return { conn, User, Order, Product, OrderItem, Country, KnowledgeChunk };
}

export async function makeMongooseBackend(): Promise<Backend> {
  const db = await connectMongoose();
  const ids = (docs: Array<{ _id: unknown }>) => docs.map((d) => String(d._id));
  return {
    name: 'mongoose',
    models: [db.User, db.Order, db.Product, db.OrderItem],
    globalModel: db.Country,
    async seed(tenantId: string, rows: SeedRow) {
      const users = ids(await db.User.insertMany(rows.users.map((u) => ({ tenantId, ...u }))));
      const products = ids(await db.Product.insertMany(rows.products.map((p) => ({ tenantId, ...p }))));
      const orders = ids(
        await db.Order.insertMany(rows.orders.map((o) => ({ tenantId, amount: o.amount, status: o.status, createdAt: o.createdAt, user: users[o.user] }))),
      );
      const items = ids(
        await db.OrderItem.insertMany(rows.items.map((i) => ({ tenantId, qty: i.qty, order: orders[i.order], product: products[i.product] }))),
      );
      return { users, products, orders, items };
    },
    async insertOrder(tenantId, userId, amount) {
      const [o] = await db.Order.insertMany([{ tenantId, user: userId, amount, status: 'paid', createdAt: new Date() }]);
      return String(o!._id);
    },
    orderUserField: 'user',
    knowledge: createMongooseKnowledgeStore(db.KnowledgeChunk),
    countAllUsers: () => db.User.countDocuments({}),
    async close() {
      await db.conn.dropDatabase();
      await db.conn.close();
    },
  };
}
