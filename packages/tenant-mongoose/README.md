# @node-tenant/tenant-mongoose

> **Per-request Mongoose connection router** for the `@node-tenant` ecosystem — schema-driven, tenant-isolated, zero boilerplate.
>
> 🌐 **Website:** [node-tenant.com](https://node-tenant.com)

[![npm version](https://img.shields.io/npm/v/@node-tenant/tenant-mongoose)](https://www.npmjs.com/package/@node-tenant/tenant-mongoose)
[![license](https://img.shields.io/npm/l/@node-tenant/tenant-mongoose)](./LICENSE)

---

## Overview

`@node-tenant/tenant-mongoose` reads the **active tenant context** from `TenantContextManager` and automatically routes every Mongoose `Model` operation to the correct tenant database — giving you full **database-per-tenant isolation** with your existing Mongoose schemas, hooks, and virtuals.

Use this package when you need:
- Mongoose-powered apps with **typed models** and schema validation
- **Zero per-route boilerplate** — tenant routing is automatic
- Full support for Mongoose **`pre`/`post` hooks**, `populate()`, and virtuals
- A built-in **connection pool cache** per tenant slug

---

## Table of Contents

- [Installation](#installation)
- [Architecture](#architecture)
- [Quick Start](#quick-start)
- [API Reference](#api-reference)
- [Examples](#examples)
  - [Define Schemas](#1-define-schemas)
  - [Basic Express Setup](#2-basic-express-setup)
  - [Multiple Models in One Request](#3-multiple-models-in-one-request)
  - [Using Hooks pre/post](#4-using-hooks-prepost)
  - [Using populate()](#5-using-populate)
  - [Custom Connection Prefix](#6-custom-connection-prefix)
  - [NestJS Integration](#7-nestjs-integration)
  - [Using Both tenant-mongodb and tenant-mongoose](#8-using-both-tenant-mongodb-and-tenant-mongoose)
- [Connection Pool Internals](#connection-pool-internals)
- [Comparison: tenant-mongoose vs tenant-mongodb](#comparison-tenant-mongoose-vs-tenant-mongodb)
- [FAQ](#faq)

---

## Installation

```bash
npm install @node-tenant/tenant-core @node-tenant/tenant-mongoose mongoose
```

```bash
pnpm add @node-tenant/tenant-core @node-tenant/tenant-mongoose mongoose
```

```bash
yarn add @node-tenant/tenant-core @node-tenant/tenant-mongoose mongoose
```

> **Peer dependency**: `mongoose >= 7.0.0` must be installed in your project.

---

## Architecture

```
HTTP Request (acme.myapp.com)
       │
       ▼
TenantMiddleware ──► resolves slug "acme", sets context
       │
       ▼
useTenantModel('User', UserSchema, getConnection)
       │
       ├──► TenantContextManager.currentOrThrow()
       │         └──► { slug: 'acme', id: '...', ... }
       │
       ├──► connectionPool.get('acme')
       │         ├── HIT:  returns cached Connection
       │         └── MISS: mongoose.createConnection('mongodb://...tenant_acme')
       │                   stores in Map<slug, Connection>
       │
       └──► conn.model('User', UserSchema)
                 └──► User.find()  ← queries tenant_acme.users
```

Connections are cached per tenant slug — no overhead on repeated requests from the same tenant.

---

## Quick Start

```ts
import express from 'express';
import { Schema } from 'mongoose';
import { TenantManager } from '@node-tenant/tenant-core';
import { tenantMiddleware, subdomainResolver } from '@node-tenant/tenant-express';
import { createConnectionPool, useTenantModel } from '@node-tenant/tenant-mongoose';

// Define your schema once — it is stateless and shared across tenants
interface IUser {
  name: string;
  email: string;
  role: 'admin' | 'member';
}

const UserSchema = new Schema<IUser>({
  name:  { type: String, required: true },
  email: { type: String, required: true, unique: true },
  role:  { type: String, enum: ['admin', 'member'], default: 'member' },
});

// Create a connection pool — connections are cached per tenant slug
const getConnection = createConnectionPool(
  'mongodb://localhost:27017', // your MongoDB URI (without DB name)
  'tenant_'                   // prefix: tenant_acme, tenant_globex, ...
);

const app = express();
app.use(express.json());

// Tenant resolution middleware (sets tenant context for each request)
app.use(tenantMiddleware({ manager, resolver: subdomainResolver(storage) }));

// Routes — useTenantModel() auto-routes to the active tenant's DB
app.get('/api/users', async (req, res) => {
  const User = useTenantModel<IUser>('User', UserSchema, getConnection);
  const users = await User.find({ role: 'member' });
  res.json(users);
});

app.post('/api/users', async (req, res) => {
  const User = useTenantModel<IUser>('User', UserSchema, getConnection);
  const user = new User(req.body);
  await user.save();
  res.status(201).json(user);
});

app.listen(3000);
```

---

## API Reference

### `createConnectionPool(baseUri, dbPrefix?)`

Creates a **memoized connection factory**. Each unique tenant slug gets one `mongoose.Connection` created on first use and reused on subsequent requests.

```ts
import { createConnectionPool } from '@node-tenant/tenant-mongoose';

const getConnection = createConnectionPool(
  'mongodb://localhost:27017', // URI without DB name
  'tenant_'                    // optional, default: 'tenant_'
);
```

| Parameter | Type | Required | Default | Description |
|---|---|---|---|---|
| `baseUri` | `string` | ✅ | — | MongoDB connection string **without** a database name |
| `dbPrefix` | `string` | ❌ | `'tenant_'` | Prefix for tenant database names |

**Returns:** `ConnectionFactory` — a function `(slug: string) => Connection`

---

### `useTenantConnection(factory)`

Reads the current tenant context and returns the **Mongoose `Connection`** for that tenant.

```ts
import { useTenantConnection } from '@node-tenant/tenant-mongoose';

const conn = useTenantConnection(getConnection);
// conn is scoped to the current request's tenant
```

| Parameter | Type | Description |
|---|---|---|
| `factory` | `ConnectionFactory` | The factory returned by `createConnectionPool` |

**Returns:** `Connection`

> ⚠️ **Throws** `TenantContextNotFoundError` if called outside an active tenant context (i.e., without tenant middleware).

---

### `useTenantModel<T>(name, schema, factory)`

Returns a **tenant-scoped Mongoose `Model<T>`**. If the model is already registered on the connection it returns the existing one (avoids "Cannot overwrite model" errors).

```ts
import { useTenantModel } from '@node-tenant/tenant-mongoose';

const User = useTenantModel<IUser>('User', UserSchema, getConnection);
const users = await User.find({ active: true });
```

| Parameter | Type | Description |
|---|---|---|
| `name` | `string` | Mongoose model name, e.g. `'User'` |
| `schema` | `Schema<T>` | Mongoose schema instance |
| `factory` | `ConnectionFactory` | The factory returned by `createConnectionPool` |

**Returns:** `Model<T>`

---

## Examples

### 1. Define Schemas

Define your schemas **once** outside of any request handler. Schemas are completely stateless — only the `Connection` carries tenant identity.

```ts
// schemas/user.schema.ts
import { Schema } from 'mongoose';

export interface IUser {
  name: string;
  email: string;
  role: 'admin' | 'member' | 'viewer';
  createdAt: Date;
  updatedAt: Date;
}

export const UserSchema = new Schema<IUser>(
  {
    name:  { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true },
    role:  { type: String, enum: ['admin', 'member', 'viewer'], default: 'member' },
  },
  { timestamps: true }
);

// Hooks work normally
UserSchema.pre('save', function (next) {
  this.email = this.email.toLowerCase().trim();
  next();
});

// Virtuals work normally
UserSchema.virtual('displayName').get(function () {
  return `${this.name} <${this.email}>`;
});
```

```ts
// schemas/order.schema.ts
import { Schema } from 'mongoose';

export interface IOrder {
  userId: string;
  items: Array<{ productId: string; qty: number; price: number }>;
  total: number;
  status: 'pending' | 'paid' | 'shipped' | 'cancelled';
  createdAt: Date;
}

export const OrderSchema = new Schema<IOrder>(
  {
    userId: { type: String, required: true, index: true },
    items:  [{ productId: String, qty: Number, price: Number }],
    total:  { type: Number, required: true },
    status: { type: String, enum: ['pending', 'paid', 'shipped', 'cancelled'], default: 'pending' },
  },
  { timestamps: true }
);
```

---

### 2. Basic Express Setup

```ts
import express from 'express';
import { createConnectionPool, useTenantModel } from '@node-tenant/tenant-mongoose';
import { UserSchema, IUser } from './schemas/user.schema';
import { OrderSchema, IOrder } from './schemas/order.schema';

const getConnection = createConnectionPool(process.env.MONGODB_URI!);

const app = express();
app.use(express.json());

// GET /api/users
app.get('/api/users', async (req, res) => {
  const User = useTenantModel<IUser>('User', UserSchema, getConnection);
  const users = await User.find().select('-__v').lean();
  res.json(users);
});

// POST /api/users
app.post('/api/users', async (req, res) => {
  const User = useTenantModel<IUser>('User', UserSchema, getConnection);
  const user = await User.create(req.body);
  res.status(201).json(user);
});

// GET /api/orders
app.get('/api/orders', async (req, res) => {
  const Order = useTenantModel<IOrder>('Order', OrderSchema, getConnection);
  const orders = await Order.find({ status: 'pending' }).sort({ createdAt: -1 });
  res.json(orders);
});

app.listen(3000);
```

---

### 3. Multiple Models in One Request

Use `useTenantConnection` when you need several models from the same connection:

```ts
import { useTenantConnection } from '@node-tenant/tenant-mongoose';
import { UserSchema, IUser } from './schemas/user.schema';
import { OrderSchema, IOrder } from './schemas/order.schema';
import { ProductSchema, IProduct } from './schemas/product.schema';

app.get('/api/dashboard', async (req, res) => {
  // Get connection once — all models share it
  const conn = useTenantConnection(getConnection);

  const User    = conn.model<IUser>('User', UserSchema);
  const Order   = conn.model<IOrder>('Order', OrderSchema);
  const Product = conn.model<IProduct>('Product', ProductSchema);

  // Run all queries in parallel
  const [userCount, recentOrders, topProducts] = await Promise.all([
    User.countDocuments({ role: 'member' }),
    Order.find({ status: 'paid' }).sort({ createdAt: -1 }).limit(5),
    Product.find({ inStock: true }).sort({ sales: -1 }).limit(10),
  ]);

  res.json({ userCount, recentOrders, topProducts });
});
```

---

### 4. Using Hooks (pre/post)

Hooks work exactly as normal — they execute within the tenant's connection context:

```ts
import { Schema } from 'mongoose';

const AuditSchema = new Schema({
  action:    String,
  userId:    String,
  timestamp: { type: Date, default: Date.now },
  metadata:  Schema.Types.Mixed,
});

// pre hook on UserSchema
UserSchema.pre('save', async function (next) {
  if (this.isModified('role')) {
    const Audit = this.db.model('Audit', AuditSchema);
    await Audit.create({
      action: 'role_changed',
      userId: this._id,
      metadata: { newRole: this.role },
    });
  }
  next();
});

// post hook
UserSchema.post('deleteOne', async function (doc) {
  const Audit = this.model.db.model('Audit', AuditSchema);
  await Audit.create({ action: 'user_deleted', userId: doc._id });
});
```

---

### 5. Using `populate()`

Cross-model references and `populate()` work as expected within the same tenant connection:

```ts
// schemas/post.schema.ts
import { Schema } from 'mongoose';

export const PostSchema = new Schema({
  title:   String,
  content: String,
  author:  { type: Schema.Types.ObjectId, ref: 'User' }, // ref to User model
  tags:    [String],
});

// Route
app.get('/api/posts', async (req, res) => {
  const conn = useTenantConnection(getConnection);
  const Post = conn.model('Post', PostSchema);
  const User = conn.model<IUser>('User', UserSchema); // register User so populate works

  const posts = await Post.find()
    .populate('author', 'name email')  // populate works across models on same connection
    .lean();

  res.json(posts);
});
```

---

### 6. Custom Connection Prefix

```ts
// Databases: myapp_acme, myapp_globex, myapp_startup
const getConnection = createConnectionPool(
  'mongodb+srv://user:pass@cluster.mongodb.net',
  'myapp_'
);
```

---

### 7. NestJS Integration

```ts
// tenant-mongoose.module.ts
import { Module, Global } from '@nestjs/common';
import { createConnectionPool } from '@node-tenant/tenant-mongoose';

@Global()
@Module({
  providers: [
    {
      provide: 'MONGOOSE_POOL',
      useFactory: () =>
        createConnectionPool(process.env.MONGODB_URI!, 'tenant_'),
    },
  ],
  exports: ['MONGOOSE_POOL'],
})
export class TenantMongooseModule {}
```

```ts
// users.service.ts
import { Injectable, Inject } from '@nestjs/common';
import { useTenantModel } from '@node-tenant/tenant-mongoose';
import type { ConnectionFactory } from '@node-tenant/tenant-mongoose';
import { UserSchema, IUser } from './schemas/user.schema';

@Injectable()
export class UsersService {
  constructor(
    @Inject('MONGOOSE_POOL') private readonly pool: ConnectionFactory,
  ) {}

  private get User() {
    return useTenantModel<IUser>('User', UserSchema, this.pool);
  }

  async findAll() {
    return this.User.find().lean();
  }

  async findById(id: string) {
    return this.User.findById(id);
  }

  async create(data: Partial<IUser>) {
    return this.User.create(data);
  }

  async updateRole(id: string, role: IUser['role']) {
    return this.User.findByIdAndUpdate(id, { role }, { new: true });
  }
}
```

---

### 8. Using Both tenant-mongodb and tenant-mongoose

The recommended production architecture: use `tenant-mongodb` for **lifecycle management** and `tenant-mongoose` for **per-request query routing**:

```ts
import { MongoClient } from 'mongodb';
import { createMongoDBDatabaseAdapter } from '@node-tenant/tenant-mongodb';
import { createConnectionPool, useTenantModel } from '@node-tenant/tenant-mongoose';

const mongoClient = new MongoClient(process.env.MONGODB_URI!);
await mongoClient.connect();

// tenant-mongodb: handles tenant lifecycle (create, delete, seed)
const dbAdapter = createMongoDBDatabaseAdapter({ client: mongoClient });

// tenant-mongoose: handles per-request Mongoose model routing
const getConnection = createConnectionPool(process.env.MONGODB_URI!);

// ── Provisioning (use tenant-mongodb) ──
async function onSignup(slug: string, name: string) {
  const tenant = await manager.createTenant({ slug, name });
  await dbAdapter.createTenantDatabase(tenant);          // create DB
  await dbAdapter.seedTenant(tenant, async (db) => {     // seed data
    await db.collection('settings').insertOne({ plan: 'free' });
  });
}

// ── Per-request queries (use tenant-mongoose) ──
app.get('/api/users', async (req, res) => {
  const User = useTenantModel<IUser>('User', UserSchema, getConnection);
  const users = await User.find();                       // Mongoose API
  res.json(users);
});
```

---

## Connection Pool Internals

`createConnectionPool` maintains a simple `Map<slug, Connection>` in memory:

```
connectionPool = Map {
  'acme'   => mongoose.Connection { db: 'tenant_acme' },
  'globex' => mongoose.Connection { db: 'tenant_globex' },
  'initech'=> mongoose.Connection { db: 'tenant_initech' },
}
```

- **First request** for a tenant: creates `mongoose.createConnection(uri/tenant_slug)` and caches it
- **Subsequent requests**: returns the cached connection instantly (no new TCP handshake)
- **Connection is reused** across all requests from the same tenant

> If you're running in a **serverless** environment (AWS Lambda, Vercel Functions), consider persisting the pool in a module-level variable or using connection warming.

---

## Comparison: tenant-mongoose vs tenant-mongodb

| | `tenant-mongoose` | `tenant-mongodb` |
|---|---|---|
| Underlying library | `mongoose` (ODM) | `mongodb` (native driver) |
| Returns | `Connection` / `Model<T>` | Raw `Db` object |
| Schemas & validation | ✅ Full Mongoose schemas | ❌ Manual |
| `pre`/`post` hooks | ✅ | ❌ |
| `populate()` / virtuals | ✅ | ❌ |
| Tenant lifecycle (create/delete) | ❌ Not included | ✅ Full |
| Built-in connection pool | ✅ | Manual |
| Context-aware routing | ✅ Auto | Manual |
| Best for | Schema-driven Mongoose apps | Custom pipelines, lifecycle ops |

---

## FAQ

**Q: Do I need to call `createConnectionPool` once or per request?**  
A: Call it **once** at app startup and reuse the returned factory everywhere. The pool handles caching internally.

**Q: Can I use the same schema across different tenants?**  
A: Yes. Schemas are stateless JavaScript objects. The same `UserSchema` instance is safely reused across all tenant connections.

**Q: What if two concurrent requests from different tenants call `useTenantModel` at the same time?**  
A: Each request has its own tenant context (via `AsyncLocalStorage`), so each call resolves to its own connection. There is no cross-tenant data leakage.

**Q: Does `useTenantModel` throw if called outside tenant middleware?**  
A: Yes — `TenantContextManager.currentOrThrow()` throws `TenantContextNotFoundError`. Always ensure the request has passed through `tenantMiddleware` before calling any tenant-scoped function.

**Q: Can I use Mongoose transactions?**  
A: Yes. Get the connection with `useTenantConnection(getConnection)` and use `conn.startSession()` to begin a transaction scoped to that tenant's database.

```ts
const conn = useTenantConnection(getConnection);
const session = await conn.startSession();
session.startTransaction();

try {
  const User = conn.model<IUser>('User', UserSchema);
  const Order = conn.model<IOrder>('Order', OrderSchema);

  await User.findByIdAndUpdate(userId, { $inc: { orderCount: 1 } }, { session });
  await Order.create([orderData], { session });

  await session.commitTransaction();
} catch (err) {
  await session.abortTransaction();
  throw err;
} finally {
  session.endSession();
}
```

---

## License

MIT © Anupam Vishwakarma
