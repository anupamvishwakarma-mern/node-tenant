/**
 * Example: Express + MongoDB + Mongoose multi-tenant app
 *
 * Demonstrates:
 * - MongoDB-backed tenant storage
 * - Database-per-tenant strategy (each tenant gets its own MongoDB database)
 * - Tenant resolution from X-Tenant-ID header
 */

import express from 'express';
import mongoose from 'mongoose';
import { MongoClient } from 'mongodb';
import { TenantManager } from '@node-tenant/tenant-core';
import { tenantMiddleware, headerResolver, getCurrentTenant } from '@node-tenant/tenant-express';
import { createMongoStorage } from '@node-tenant/tenant-storage-mongodb';

// ── Bootstrap ─────────────────────────────────────────────────────────────────

const MONGO_URI = process.env['MONGO_URI'] ?? 'mongodb://localhost:27017';
const controlClient = new MongoClient(MONGO_URI);

await controlClient.connect();
const controlDb = controlClient.db('tenant_control');
const storage = createMongoStorage(controlDb);

const manager = new TenantManager({ storage });

// ── Per-tenant Mongoose connection cache ───────────────────────────────────────

const connections = new Map<string, mongoose.Connection>();

function getTenantConnection(slug: string): mongoose.Connection {
  let conn = connections.get(slug);
  if (!conn) {
    conn = mongoose.createConnection(`${MONGO_URI}/tenant_${slug}`);
    connections.set(slug, conn);
  }
  return conn;
}

// ── Mongoose schemas (per-tenant) ─────────────────────────────────────────────

const CandidateSchema = new mongoose.Schema({
  name: String,
  email: String,
  skills: [String],
  createdAt: { type: Date, default: Date.now },
});

// ── Express app ───────────────────────────────────────────────────────────────

const app = express();
app.use(express.json());

app.use(
  tenantMiddleware({
    manager,
    resolver: headerResolver(storage, 'x-tenant-id'),
    required: false,
  }),
);

app.get('/health', (_req, res) => res.json({ ok: true }));

app.get('/me', (_req, res) => {
  const ctx = getCurrentTenant();
  res.json({ tenant: ctx });
});

app.get('/candidates', async (_req, res, next) => {
  try {
    const ctx = getCurrentTenant();
    const conn = getTenantConnection(ctx.slug);
    const Candidate = conn.model('Candidate', CandidateSchema);
    const candidates = await Candidate.find();
    res.json(candidates);
  } catch (err) {
    next(err);
  }
});

app.post('/candidates', async (req, res, next) => {
  try {
    const ctx = getCurrentTenant();
    const conn = getTenantConnection(ctx.slug);
    const Candidate = conn.model('Candidate', CandidateSchema);
    const candidate = await Candidate.create(req.body);
    res.status(201).json(candidate);
  } catch (err) {
    next(err);
  }
});

// ── Admin: provision tenants ──────────────────────────────────────────────────

app.post('/admin/tenants', async (req, res, next) => {
  try {
    const { name, slug } = req.body as { name: string; slug: string };
    const tenant = await manager.createTenant({
      name,
      slug,
      strategy: 'database',
      status: 'active',
      config: {},
    });
    res.status(201).json(tenant);
  } catch (err) {
    next(err);
  }
});

const PORT = process.env['PORT'] ?? 3001;
app.listen(PORT, () => {
  console.log(`MongoDB multi-tenant server on port ${PORT}`);
  console.log('Try: curl -H "x-tenant-id: acme" http://localhost:3001/me');
});
