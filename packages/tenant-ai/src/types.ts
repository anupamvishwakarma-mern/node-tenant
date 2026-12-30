import type { Permission } from '@node-tenant/tenant-core';

// ─────────────────────────────────────────────────────────────────────────────
// Semantic model: the ORM-neutral picture of the data the AI may see.
// ─────────────────────────────────────────────────────────────────────────────

/** Field types the AI works with. Anything else is hidden. */
export type FieldType = 'string' | 'number' | 'boolean' | 'date' | 'id';

/** One field found by discovery (before hiding). */
export interface DiscoveredField {
  /** Name the AI uses, e.g. `age`, `id`, `address.city`. */
  name: string;
  /** `null` = a type the gateway can't query safely (Mixed, Json, Buffer, …) → hidden. */
  type: FieldType | null;
  /** The ORM already hides it (e.g. Mongoose `select: false`). */
  hiddenByOrm?: boolean;
  /** The field holds the id of a record of this model (foreign key), known or not. Phase 6 writes check it. */
  referencesModel?: string;
}

/** One relation found by discovery. */
export interface DiscoveredRelation {
  /** Name the AI uses in `include`, e.g. `user`, `orders`. */
  name: string;
  /** Target model name. */
  target: string;
  /** `one` = a single related record, `many` = a list. */
  kind: 'one' | 'many';
  /** For `one`: the field on THIS model that holds the related id (Prisma `userId`, Mongoose `user`). */
  foreignKey?: string;
}

/** What a discovery adapter reports for one model. */
export interface DiscoveredEntity {
  name: string;
  fields: DiscoveredField[];
  relations: DiscoveredRelation[];
  /** The field that holds the tenant id. The gateway refuses models without one. */
  tenantField: string | null;
}

export interface SemanticField {
  name: string;
  type: FieldType;
  /** Values are redacted before they reach the LLM; the field can't be filtered, sorted or grouped. */
  redacted: boolean;
  /** How (Phase 3). Set when `redacted` is true. */
  strategy?: 'mask' | 'hash' | 'drop';
}

export interface SemanticRelation {
  name: string;
  target: string;
  kind: 'one' | 'many';
}

export interface SemanticEntity {
  name: string;
  fields: ReadonlyMap<string, SemanticField>;
  relations: ReadonlyMap<string, SemanticRelation>;
  tenantField: string;
  /** Fields that exist but are hidden (sensitive, `hide`, unsupported type). Never shown to the AI. */
  hiddenFields: ReadonlySet<string>;
  /** PermissionEngine level the user needs to read this model. */
  requiredPermission: Permission;
}

// ─────────────────────────────────────────────────────────────────────────────
// Query plan: the ONLY thing the AI can send.
// ─────────────────────────────────────────────────────────────────────────────

export const FILTER_OPS = ['eq', 'ne', 'gt', 'gte', 'lt', 'lte', 'in', 'contains'] as const;
export type FilterOp = (typeof FILTER_OPS)[number];

export const AGGREGATE_FNS = ['sum', 'avg', 'min', 'max'] as const;
export type AggregateFn = (typeof AGGREGATE_FNS)[number];

export type PlanValue = string | number | boolean | null;

/** What the AI sends (after JSON parsing). Note: there is no tenant field, by design. */
export interface QueryPlan {
  model: string;
  filters?: Array<{ field: string; op: FilterOp; value: PlanValue | PlanValue[] }>;
  select?: string[];
  sortBy?: { field: string; direction?: 'asc' | 'desc' } | Array<{ field: string; direction?: 'asc' | 'desc' }>;
  limit?: number;
  count?: boolean;
  aggregate?: { fn: AggregateFn; field: string };
  groupBy?: string[];
  include?: string[];
}

/** A filter after validation: the value has the field's real type. */
export interface CompiledFilter {
  field: string;
  type: FieldType;
  op: FilterOp;
  /** Date values are `Date`; `in` values are arrays. Never an object. */
  value: string | number | boolean | Date | null | Array<string | number | boolean | Date>;
}

export interface CompiledInclude {
  relation: string;
  target: string;
  kind: 'one' | 'many';
  /** Visible fields of the target model. */
  select: string[];
  children: CompiledInclude[];
}

/** A validated plan. Only this reaches an executor. */
export interface CompiledQuery {
  model: string;
  mode: 'rows' | 'count' | 'aggregate' | 'group';
  filters: CompiledFilter[];
  select: string[];
  sort: Array<{ field: string; direction: 'asc' | 'desc' }>;
  limit: number;
  aggregate?: { fn: AggregateFn; field: string };
  groupBy: string[];
  include: CompiledInclude[];
}

/** What an executor returns. */
export type ExecutorResult =
  | { mode: 'rows'; rows: Array<Record<string, unknown>> }
  | { mode: 'count'; count: number }
  | { mode: 'aggregate'; value: number | string | null }
  | { mode: 'group'; groups: Array<{ key: Record<string, unknown>; count: number; value?: number | string | null }> };

export interface ExecutionContext {
  /** From the tenant context only (AsyncLocalStorage). */
  tenantId: string;
  timeoutMs: number;
  /** Cap for included lists (to-many relations). */
  maxRows: number;
  /**
   * The database adapter's `scope(query, tenantId)` from createTenant({ adapter }), when it
   * matches this executor's query language (e.g. MongoDB filters). Executors fall back to
   * their own `{ <tenantField>: tenantId }` filter.
   */
  scope?: (query: Record<string, unknown>, tenantId: string) => Record<string, unknown>;
  /** Name of the database adapter (`'mongodb'`, `'postgres'`, …) or undefined. */
  adapterName?: string;
  /** The app's fixed filter for a model (`rowFilters`), in the ORM's own `where` / filter form. */
  rowFilter?: (model: string) => Record<string, unknown> | undefined;
}

// ─────────────────────────────────────────────────────────────────────────────
// Discovery adapters (pluggable: one per ORM).
// ─────────────────────────────────────────────────────────────────────────────

/** A model the gateway can describe and query. Produced by a discovery adapter. */
export interface AIModelSource {
  entity: DiscoveredEntity;
  /**
   * Run a validated query for the tenant in `ctx.tenantId`. MUST add the tenant filter
   * to every collection/table it touches (including joins) and must only READ.
   */
  execute(query: CompiledQuery, ctx: ExecutionContext): Promise<ExecutorResult>;
  /**
   * Phase 6: apply ONE approved change for `ctx.tenantId`. Create sets the tenant field from
   * ctx; update matches by id AND tenant and must change exactly one row (else NOT_FOUND).
   * Never deletes, never touches more than one row.
   */
  write?(op: WriteOp, ctx: ExecutionContext): Promise<{ id: string }>;
  /** True when execute() and write() apply `ctx.rowFilter` to every model they touch. */
  supportsRowFilters?: boolean;
}

/** One approved change (Phase 6). Values are already validated. */
export type WriteOp =
  | { kind: 'create'; values: Record<string, string | number | boolean | Date | null> }
  | { kind: 'update'; id: string; values: Record<string, string | number | boolean | Date | null> };

export interface DiscoveryAdapter {
  /** Short name, e.g. `'mongoose'`. */
  name: string;
  /** True when `model` is something this adapter understands. */
  matches(model: unknown): boolean;
  /**
   * Describe `model`. `knownModels` = names of every model passed to createTenantAI()
   * (relations to other models are dropped). Must not open connections.
   */
  discover(model: unknown, knownModels: ReadonlySet<string>): AIModelSource;
  /** Model name without full discovery (used to build `knownModels`). */
  nameOf(model: unknown): string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Users, LLM, options.
// ─────────────────────────────────────────────────────────────────────────────

/** The person asking. Comes from YOUR auth (e.g. `req.user`), never from the question. */
export interface AIUser {
  id: string;
  /** PermissionEngine level: 'read' | 'write' | 'admin' | 'owner'. */
  permission: Permission;
  /** Access tags for knowledge chunks (Phase 5), e.g. ['hr']. From YOUR auth. */
  tags?: string[];
}

/** Neutral tool definition (JSON Schema parameters). Provider adapters convert it. */
export interface ToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface LLMToolCall {
  id: string;
  name: string;
  /** Object or JSON string (some providers send strings). */
  arguments: unknown;
}

export type LLMMessage =
  | { role: 'system'; content: string }
  | { role: 'user'; content: string }
  | {
      role: 'assistant';
      content: string;
      toolCalls?: LLMToolCall[];
      /**
       * The provider's own response content (e.g. Anthropic content blocks with thinking, Gemini parts
       * with thought signatures). Opaque to tenant-ai; provider adapters send it back UNCHANGED.
       */
      raw?: unknown;
    }
  | { role: 'tool'; toolCallId: string; name: string; content: string };

export interface LLMResponse {
  /** Final answer text (when there are no tool calls). */
  text?: string;
  toolCalls?: LLMToolCall[];
  /** Provider's own response content, replayed unchanged on the next round (see LLMMessage). */
  raw?: unknown;
}

/** Your AI. Any provider or a local model: take messages + tools, return text or tool calls. */
export type LLMFunction = (request: { messages: LLMMessage[]; tools: ToolDefinition[] }) => Promise<LLMResponse>;

export interface RateLimit {
  /** Max queries in the window. */
  max: number;
  /** Window length in ms. Default 60 000. */
  windowMs?: number;
}

export interface AILimits {
  /** Max rows per query (bigger `limit` is capped). Default 50. */
  maxRows?: number;
  /** Max relation depth in `include` (`order.user` = 2). Default 2. */
  maxJoinDepth?: number;
  /** Max `groupBy` fields. Default 2. */
  maxGroupBy?: number;
  /** Query timeout in ms. Default 5000. */
  timeoutMs?: number;
  /** Max filters per query. Default 10. */
  maxFilters?: number;
  /** Max tool-call rounds in one `ask()`. Default 5. */
  maxIterations?: number;
  /** Queries per tenant. Default 120 per minute. `false` = off. */
  perTenant?: RateLimit | false;
  /** Queries per user. Default 30 per minute. `false` = off. */
  perUser?: RateLimit | false;
}

/** One audit entry. Written to `audit_logs` (your storage adapter) for every plan. */
export interface AIAuditEntry {
  tenantId: string;
  userId: string;
  outcome: 'accepted' | 'rejected' | 'denied' | 'error';
  models: string[];
  fields: string[];
  /** Filter values are HMAC-hashed, never stored in clear text. */
  filters: Array<{ field: string; op: string; value: string }>;
  rowCount: number;
  durationMs: number;
  /** Error code when not accepted. */
  code?: string;
  /** Redacted fields that ran (`User.email`). */
  redacted: string[];
  /** PII found in free text and replaced (`Product.notes:email`). Never the values. */
  pii?: string[];
  /** Saved definition the plan used (Phase 4). */
  definition?: string;
  /** What happened. Default 'query'. Phase 5: 'search'. Phase 6: 'propose' | 'approve' | 'reject'. */
  event?: 'query' | 'search' | 'propose' | 'approve' | 'reject';
  /** Phase 6: the pending action this entry is about. */
  actionId?: string;
  capped: boolean;
}
