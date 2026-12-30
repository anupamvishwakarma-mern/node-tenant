/**
 * Phase 5 — tenant-scoped knowledge (RAG) and conversation history.
 *
 * - Every chunk is tagged at ingestion with tenantId (from the tenant CONTEXT, never an
 *   argument), source, the minimum permission needed to read it, and optional access tags.
 * - Retrieval filters by tenant, permission and tags INSIDE the store query, before ranking.
 *   The gateway checks every returned chunk again and fails closed (INTEGRITY_ERROR).
 * - Embedding cache, conversation history and any other key are built with scopedKey(),
 *   which can't collide across tenants or users.
 * - You bring the embedding function (any provider or a local model). Nothing is bundled.
 */
import { createHash, randomUUID } from 'node:crypto';
import { PermissionEngine, type Permission, type TenantContext } from '@node-tenant/tenant-core';
import { TenantAIError } from './errors.js';
import type { AIUser } from './types.js';

const PERMISSIONS: readonly Permission[] = ['read', 'write', 'admin', 'owner'];

/**
 * A key that is unique per (tenant, ...parts). JSON array encoding is unambiguous:
 * scopedKey('a:b', 'c') !== scopedKey('a', 'b:c').
 */
export function scopedKey(tenantId: string, ...parts: string[]): string {
  if (typeof tenantId !== 'string' || !tenantId) throw new TenantAIError('NO_TENANT', 'A scoped key needs a tenant id.');
  return JSON.stringify(['tenant-ai', tenantId, ...parts]);
}

export interface KnowledgeChunk {
  id: string;
  tenantId: string;
  source: string;
  /** Minimum PermissionEngine level to read this chunk. */
  permission: Permission;
  /** If not empty, the user needs at least one of these tags. */
  tags: string[];
  text: string;
  vector: number[];
  createdAt: Date;
}

export interface KnowledgeSearch {
  tenantId: string;
  vector: number[];
  k: number;
  /** Chunk permission levels the user may read. */
  permissions: Permission[];
  /** The user's tags; chunks with tags need one of them. */
  tags: string[];
}

/** Where chunks live. A store MUST apply tenantId / permissions / tags in its query, before ranking. */
export interface KnowledgeStore {
  add(chunks: KnowledgeChunk[]): Promise<void>;
  search(query: KnowledgeSearch): Promise<Array<KnowledgeChunk & { score: number }>>;
  deleteSource(tenantId: string, source: string): Promise<number>;
}

export type EmbedFunction = (texts: string[]) => Promise<number[][]>;

export interface KnowledgeOptions {
  tenant: { current(): TenantContext | undefined };
  /** Your embedding model: texts → vectors (same length every time). */
  embed: EmbedFunction;
  /** Default: in-memory (tests, demos). Use a database store in production. */
  store?: KnowledgeStore;
  /** Characters per chunk. Default 800. */
  chunkSize?: number;
}

export interface IngestOptions {
  /** Where the text came from: 'handbook.pdf', 'ticket/123'. Re-ingesting a source replaces it. */
  source: string;
  text: string;
  /** Minimum permission to read it. Default 'read'. */
  permission?: Permission;
  /** Only users with one of these tags may read it (e.g. ['hr']). Default: everyone with the permission. */
  tags?: string[];
}

export interface KnowledgeHit {
  source: string;
  text: string;
  score: number;
}

export interface TenantKnowledge {
  /** Add text for the CURRENT tenant. */
  ingest(input: IngestOptions): Promise<{ chunks: number }>;
  /** Remove a source of the CURRENT tenant. */
  remove(source: string): Promise<number>;
  /** Search the CURRENT tenant's knowledge as `user`. */
  search(query: string, options: { user: AIUser; limit?: number }): Promise<KnowledgeHit[]>;
}

export const MAX_KNOWLEDGE_HITS = 10;
const MAX_TEXT = 1_000_000;
const MAX_TAGS = 20;
const TAG = /^[\w.:-]{1,40}$/;

function currentTenant(tenant: KnowledgeOptions['tenant']): string {
  const ctx = tenant.current();
  if (!ctx || typeof ctx.id !== 'string' || !ctx.id) {
    throw new TenantAIError('NO_TENANT', 'No tenant in the current request. Knowledge is always read and written inside a tenant context.');
  }
  return ctx.id;
}

/** Split text into chunks of about `size` characters, on paragraph / sentence boundaries. */
export function chunkText(text: string, size = 800): string[] {
  const clean = text.replace(/\r\n/g, '\n').trim();
  if (!clean) return [];
  const pieces = clean.split(/\n{2,}|(?<=[.!?])\s+/);
  const out: string[] = [];
  let cur = '';
  for (const p of pieces) {
    if (p.length > size) {
      if (cur) out.push(cur);
      cur = '';
      for (let i = 0; i < p.length; i += size) out.push(p.slice(i, i + size));
      continue;
    }
    if (cur && cur.length + p.length + 1 > size) {
      out.push(cur);
      cur = p;
    } else {
      cur = cur ? `${cur} ${p}` : p;
    }
  }
  if (cur) out.push(cur);
  return out;
}

export function cosine(a: number[], b: number[]): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) {
    dot += a[i]! * b[i]!;
    na += a[i]! * a[i]!;
    nb += b[i]! * b[i]!;
  }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

/** Permission levels a user may read. */
export function readableLevels(user: AIUser): Permission[] {
  return PERMISSIONS.filter((p) => PermissionEngine.satisfies(user.permission, p));
}

function checkTags(tags: unknown, where: string): string[] {
  if (tags === undefined) return [];
  if (!Array.isArray(tags) || tags.length > MAX_TAGS || tags.some((t) => typeof t !== 'string' || !TAG.test(t))) {
    throw new TenantAIError('CONFIG', `${where}: tags are up to ${MAX_TAGS} short words (letters, digits, . : - _).`);
  }
  return [...new Set(tags as string[])];
}

/** Can this user read this chunk? Used by stores and re-checked by the gateway. */
export function chunkVisible(chunk: Pick<KnowledgeChunk, 'tenantId' | 'permission' | 'tags'>, q: Pick<KnowledgeSearch, 'tenantId' | 'permissions' | 'tags'>): boolean {
  return chunk.tenantId === q.tenantId && q.permissions.includes(chunk.permission) && (chunk.tags.length === 0 || chunk.tags.some((t) => q.tags.includes(t)));
}

/** In-memory store (tests, demos, small apps). Filters by tenant before ranking. */
export function createMemoryKnowledgeStore(): KnowledgeStore {
  const byTenant = new Map<string, KnowledgeChunk[]>();
  return {
    async add(chunks) {
      for (const c of chunks) {
        const list = byTenant.get(c.tenantId) ?? [];
        list.push(structuredClone(c));
        byTenant.set(c.tenantId, list);
      }
    },
    async search(q) {
      return (byTenant.get(q.tenantId) ?? [])
        .filter((c) => chunkVisible(c, q))
        .map((c) => ({ ...structuredClone(c), score: cosine(q.vector, c.vector) }))
        .sort((a, b) => b.score - a.score)
        .slice(0, q.k);
    },
    async deleteSource(tenantId, source) {
      const list = byTenant.get(tenantId) ?? [];
      const keep = list.filter((c) => c.source !== source);
      byTenant.set(tenantId, keep);
      return list.length - keep.length;
    },
  };
}

export function createTenantKnowledge(options: KnowledgeOptions): TenantKnowledge {
  if (!options?.tenant || typeof options.tenant.current !== 'function') throw new TenantAIError('CONFIG', 'createTenantKnowledge needs { tenant } from createTenant().');
  if (typeof options.embed !== 'function') throw new TenantAIError('CONFIG', 'createTenantKnowledge needs { embed: (texts) => Promise<number[][]> }.');
  const store = options.store ?? createMemoryKnowledgeStore();
  const size = options.chunkSize ?? 800;
  // Embedding cache: keys include the tenant, so one tenant's text never answers another's lookup.
  const cache = new Map<string, number[]>();

  const embed = async (tenantId: string, texts: string[]): Promise<number[][]> => {
    const keys = texts.map((t) => scopedKey(tenantId, 'embed', createHash('sha256').update(t).digest('hex')));
    const missing = texts.filter((_, i) => !cache.has(keys[i]!));
    if (missing.length) {
      const vectors = await options.embed(missing);
      if (!Array.isArray(vectors) || vectors.length !== missing.length || vectors.some((v) => !Array.isArray(v) || v.some((x) => typeof x !== 'number'))) {
        throw new TenantAIError('EXECUTION_FAILED', 'embed() must return one number[] per text.');
      }
      let j = 0;
      for (let i = 0; i < texts.length; i++) if (!cache.has(keys[i]!)) cache.set(keys[i]!, vectors[j++]!);
      while (cache.size > 2000) cache.delete(cache.keys().next().value!);
    }
    return keys.map((k) => cache.get(k)!);
  };

  return {
    async ingest(input) {
      const tenantId = currentTenant(options.tenant);
      if (!input || typeof input.source !== 'string' || !input.source || input.source.length > 200) throw new TenantAIError('CONFIG', 'ingest: source is a name up to 200 characters.');
      if (typeof input.text !== 'string' || input.text.length > MAX_TEXT) throw new TenantAIError('CONFIG', `ingest: text is a string up to ${MAX_TEXT} characters.`);
      const permission = input.permission ?? 'read';
      if (!PERMISSIONS.includes(permission)) throw new TenantAIError('CONFIG', `ingest: permission is one of ${PERMISSIONS.join(', ')}.`);
      const tags = checkTags(input.tags, 'ingest');
      const texts = chunkText(input.text, size);
      const vectors = texts.length ? await embed(tenantId, texts) : [];
      await store.deleteSource(tenantId, input.source);
      const now = new Date();
      await store.add(texts.map((text, i) => ({ id: randomUUID(), tenantId, source: input.source, permission, tags, text, vector: vectors[i]!, createdAt: now })));
      return { chunks: texts.length };
    },
    async remove(source) {
      return store.deleteSource(currentTenant(options.tenant), source);
    },
    async search(query, opts) {
      const tenantId = currentTenant(options.tenant);
      const user = opts?.user;
      if (!user || typeof user.id !== 'string' || !PERMISSIONS.includes(user.permission)) {
        throw new TenantAIError('NO_USER', 'search needs { user: { id, permission } } from your auth.');
      }
      if (typeof query !== 'string' || !query.trim() || query.length > 1000) throw new TenantAIError('INVALID_PLAN', 'Search text must be 1-1000 characters.');
      const k = Math.min(Math.max(1, Math.floor(Number(opts.limit ?? 5)) || 5), MAX_KNOWLEDGE_HITS);
      const q: KnowledgeSearch = { tenantId, vector: (await embed(tenantId, [query]))[0]!, k, permissions: readableLevels(user), tags: checkTags(user.tags ?? [], 'user') };
      const hits = await store.search(q);
      // Fail closed: a store that returns another tenant's (or a forbidden) chunk is a bug.
      if (!Array.isArray(hits) || hits.some((h) => !chunkVisible(h, q))) {
        throw new TenantAIError('INTEGRITY_ERROR', 'The knowledge store returned a chunk this user may not read. Nothing was returned.');
      }
      return hits.slice(0, k).map((h) => ({ source: h.source, text: h.text, score: Math.round(h.score * 1000) / 1000 }));
    },
  };
}

// ── Database stores ─────────────────────────────────────────────────────────
// Both keep the tenant / permission / tag filter in the database query. Vectors are stored as
// JSON text and ranked in process over at most `maxCandidates` rows of THIS tenant. For large
// corpora, write a store on a vector database with the same filter in its query
// (e.g. pgvector: WHERE tenant_id = $1 AND permission = ANY($2) ORDER BY embedding <=> $3).

interface StoreOptions {
  /** Max rows of the tenant ranked per search. Default 2000. */
  maxCandidates?: number;
  /** Warning output. Default: console.warn. */
  logger?: { warn(message: string): void };
}

/** Keep the newest `max` rows; warn once when older chunks are left out of a search. */
function capCandidates<T>(options: StoreOptions, max: number): (rows: T[]) => T[] {
  let warned = false;
  return (rows) => {
    if (rows.length <= max) return rows;
    if (!warned) {
      warned = true;
      (options.logger ?? console).warn(
        `[tenant-ai] WARNING: a tenant has more than ${max} knowledge chunks; only the newest ${max} are searched. ` +
          'Raise maxCandidates or use a store on a vector database.',
      );
    }
    return rows.slice(0, max);
  };
}

const tagsToText = (tags: string[]) => (tags.length ? `|${tags.join('|')}|` : '');
const tagsFromText = (s: unknown) => (typeof s === 'string' && s ? s.split('|').filter(Boolean) : []);

function rowToChunk(r: Record<string, unknown>): KnowledgeChunk {
  return {
    id: String(r['id'] ?? r['_id']),
    tenantId: String(r['tenantId']),
    source: String(r['source']),
    permission: r['permission'] as Permission,
    tags: tagsFromText(r['tags']),
    text: String(r['text']),
    vector: JSON.parse(String(r['vector'])) as number[],
    createdAt: r['createdAt'] instanceof Date ? r['createdAt'] : new Date(String(r['createdAt'])),
  };
}

/**
 * Prisma store on a model like:
 *   model KnowledgeChunk { id String @id  tenantId String  source String  permission String
 *     tags String  text String  vector String  createdAt DateTime @default(now())  @@index([tenantId, source]) }
 * (MySQL: text/vector @db.Text, SQL Server: @db.NVarChar(Max).)
 */
export function createPrismaKnowledgeStore(delegate: unknown, options: StoreOptions = {}): KnowledgeStore {
  const d = delegate as {
    createMany(a: unknown): Promise<unknown>;
    findMany(a: unknown): Promise<Array<Record<string, unknown>>>;
    deleteMany(a: unknown): Promise<{ count: number }>;
  };
  const max = options.maxCandidates ?? 2000;
  const cap = capCandidates<Record<string, unknown>>(options, max);
  return {
    async add(chunks) {
      if (!chunks.length) return;
      await d.createMany({ data: chunks.map((c) => ({ ...c, tags: tagsToText(c.tags), vector: JSON.stringify(c.vector) })) });
    },
    async search(q) {
      const tagFilter = [{ tags: '' }, ...q.tags.map((t) => ({ tags: { contains: `|${t}|` } }))];
      const rows = await d.findMany({
        where: { AND: [{ tenantId: q.tenantId }, { permission: { in: q.permissions } }, { OR: tagFilter }] },
        orderBy: { createdAt: 'desc' },
        take: max + 1,
      });
      return cap(rows)
        .map(rowToChunk)
        .map((c) => ({ ...c, score: cosine(q.vector, c.vector) }))
        .sort((a, b) => b.score - a.score)
        .slice(0, q.k);
    },
    async deleteSource(tenantId, source) {
      return (await d.deleteMany({ where: { tenantId, source } })).count;
    },
  };
}

/** Mongoose store on a model with fields tenantId, source, permission, tags: [String], text, vector: [Number], createdAt. */
export function createMongooseKnowledgeStore(model: unknown, options: StoreOptions = {}): KnowledgeStore {
  const m = model as {
    insertMany(docs: unknown[]): Promise<unknown>;
    find(filter: unknown): { sort(s: unknown): { limit(n: number): { lean(): Promise<Array<Record<string, unknown>>> } } };
    deleteMany(filter: unknown): Promise<{ deletedCount?: number }>;
  };
  const max = options.maxCandidates ?? 2000;
  const cap = capCandidates<Record<string, unknown>>(options, max);
  return {
    async add(chunks) {
      if (!chunks.length) return;
      await m.insertMany(chunks.map(({ id: _id, ...c }) => c));
    },
    async search(q) {
      const rows = await m
        .find({ tenantId: { $eq: q.tenantId }, permission: { $in: q.permissions }, $or: [{ tags: { $size: 0 } }, { tags: { $in: q.tags } }] })
        .sort({ createdAt: -1 })
        .limit(max + 1)
        .lean();
      return cap(rows)
        .map((r) => ({ ...rowToChunk({ ...r, tags: '', vector: '[]' }), tags: (r['tags'] as string[]) ?? [], vector: (r['vector'] as number[]) ?? [] }))
        .map((c) => ({ ...c, score: cosine(q.vector, c.vector) }))
        .sort((a, b) => b.score - a.score)
        .slice(0, q.k);
    },
    async deleteSource(tenantId, source) {
      return (await m.deleteMany({ tenantId: { $eq: tenantId }, source: { $eq: source } })).deletedCount ?? 0;
    },
  };
}

// ── Conversation history ────────────────────────────────────────────────────

export interface ConversationTurn {
  question: string;
  answer: string;
}

/** Keyed by scopedKey(tenantId, userId, conversationId), built by the gateway. */
export interface ConversationStore {
  load(key: string): Promise<ConversationTurn[]>;
  save(key: string, turns: ConversationTurn[]): Promise<void>;
}

export function createMemoryConversationStore(maxConversations = 10_000): ConversationStore {
  const map = new Map<string, ConversationTurn[]>();
  return {
    async load(key) {
      return structuredClone(map.get(key) ?? []);
    },
    async save(key, turns) {
      map.delete(key);
      map.set(key, structuredClone(turns));
      while (map.size > maxConversations) map.delete(map.keys().next().value!);
    },
  };
}
