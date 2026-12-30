/**
 * Phase 6 — write actions with human approval. OFF unless `writes` is configured.
 *
 * The AI can only PROPOSE a change (`propose_change`). Nothing is written until your app calls
 * `ai.approve(actionId, { user })` for a person with the write permission, in the same tenant.
 *
 * - Per-model, per-field opt-in: `writes: { allow: { Order: { update: ['status'] } } }`.
 * - Create or update ONE record by id. No deletes, no bulk changes, no raw queries.
 * - The tenant field and ids are never writable; the tenant comes from the context.
 * - Every reference (foreign key) a change sets must point at a record of the SAME tenant,
 *   checked when proposed and again when approved.
 * - Idempotent: an action runs at most once; approving again returns the first result.
 * - Every proposal, approval, rejection and failure is audited (values hashed).
 */
import { randomUUID } from 'node:crypto';
import type { Permission } from '@node-tenant/tenant-core';
import { TenantAIError } from './errors.js';
import { scopedKey } from './knowledge.js';
import type { DiscoveredEntity, SemanticEntity, WriteOp } from './types.js';
import { compileWriteValue, parsePlanInput } from './validate.js';

export const PROPOSE_TOOL_NAME = 'propose_change';

export interface WriteRules {
  /** Fields the AI may set when creating a record. */
  create?: string[];
  /** Fields the AI may change on an existing record. */
  update?: string[];
}

export interface WritesOptions {
  /** Per model: which fields may be created / updated. Models not listed are read-only. */
  allow: Record<string, WriteRules>;
  /**
   * The same models on a WRITABLE connection. Required in production when the read models use a
   * read-only connection (`readOnlyConnection: true`). Default: the read models.
   */
  models?: unknown[];
  /** Permission the APPROVING person needs. Default 'write'. */
  permission?: Permission;
  /** Pending actions expire after this. Default 15 minutes. */
  expiresInMs?: number;
  /** Where pending actions live. Default: in memory (one process). */
  store?: PendingActionStore;
  /** May the person who asked the AI also approve the change? Default true. */
  allowSelfApproval?: boolean;
}

export type ActionStatus = 'pending' | 'executing' | 'executed' | 'rejected' | 'failed' | 'expired';

export interface PendingAction {
  id: string;
  tenantId: string;
  /** The user who asked the AI. */
  requestedBy: string;
  model: string;
  kind: 'create' | 'update';
  /** For update: the record id. */
  targetId?: string;
  /** JSON-safe values (dates as ISO strings). */
  values: Record<string, string | number | boolean | null>;
  /** For update: what those fields held when the change was proposed. A later edit blocks approval. */
  before?: Record<string, string | number | boolean | null>;
  status: ActionStatus;
  createdAt: string;
  expiresAt: string;
  decidedBy?: string;
  /** Id of the created / updated record, once executed. */
  resultId?: string;
}

/** Storage for pending actions. Every method is scoped by tenantId. */
export interface PendingActionStore {
  get(tenantId: string, id: string): Promise<PendingAction | undefined>;
  put(action: PendingAction): Promise<void>;
  /** Atomically move 'pending' → 'executing'. False if it was not 'pending' (approved twice, races). */
  claim(tenantId: string, id: string): Promise<boolean>;
  list(tenantId: string): Promise<PendingAction[]>;
}

export function createMemoryActionStore(): PendingActionStore {
  const map = new Map<string, PendingAction>();
  const key = (tenantId: string, id: string) => scopedKey(tenantId, 'action', id);
  return {
    async get(tenantId, id) {
      const a = map.get(key(tenantId, id));
      return a ? structuredClone(a) : undefined;
    },
    async put(action) {
      map.set(key(action.tenantId, action.id), structuredClone(action));
      if (map.size > 50_000) map.delete(map.keys().next().value!);
    },
    async claim(tenantId, id) {
      const a = map.get(key(tenantId, id));
      if (!a || a.status !== 'pending') return false;
      a.status = 'executing'; // synchronous check-and-set: no await between read and write
      return true;
    },
    async list(tenantId) {
      return [...map.values()].filter((a) => a.tenantId === tenantId).map((a) => structuredClone(a));
    },
  };
}

export interface CompiledWriteRules {
  model: string;
  create: Set<string>;
  update: Set<string>;
  /** field → target model, for references that must stay inside the tenant. */
  references: Map<string, string>;
}

/** Check `writes.allow` against what the AI can see. Throws CONFIG. */
export function compileWriteRules(
  allow: Record<string, WriteRules> | undefined,
  models: ReadonlyMap<string, SemanticEntity>,
  discovered: ReadonlyMap<string, DiscoveredEntity>,
): Map<string, CompiledWriteRules> {
  const out = new Map<string, CompiledWriteRules>();
  if (!allow || typeof allow !== 'object' || Array.isArray(allow)) {
    throw new TenantAIError('CONFIG', "writes.allow must be an object: { Order: { update: ['status'] } }.");
  }
  for (const [model, rules] of Object.entries(allow)) {
    const entity = models.get(model);
    const raw = discovered.get(model);
    if (!entity || !raw) throw new TenantAIError('CONFIG', `writes.allow: '${model}' is not in models: [...] (or it is hidden).`);
    const compiled: CompiledWriteRules = { model, create: new Set(), update: new Set(), references: new Map() };
    for (const kind of ['create', 'update'] as const) {
      const list = rules?.[kind];
      if (list === undefined) continue;
      if (!Array.isArray(list) || list.length === 0) throw new TenantAIError('CONFIG', `writes.allow.${model}.${kind} must be a non-empty list of fields.`);
      for (const name of list) {
        const f = entity.fields.get(name);
        if (!f) throw new TenantAIError('CONFIG', `writes.allow.${model}.${kind}: '${name}' is not a visible field of ${model}.`);
        if (f.redacted) throw new TenantAIError('CONFIG', `writes.allow.${model}.${kind}: '${name}' is redacted, so the AI can't write it.`);
        if (name === 'id') throw new TenantAIError('CONFIG', `writes.allow.${model}.${kind}: ids are never writable.`);
        const rel = raw.relations.find((r) => r.kind === 'one' && r.foreignKey === name);
        const ref = rel?.target ?? raw.fields.find((x) => x.name === name)?.referencesModel;
        if (ref !== undefined) {
          if (!models.has(ref)) {
            throw new TenantAIError('CONFIG', `writes.allow.${model}.${kind}: '${name}' points at ${ref}, which is not in models: [...], so references can't be checked.`);
          }
          compiled.references.set(name, ref);
        } else if (f.type === 'id') {
          throw new TenantAIError('CONFIG', `writes.allow.${model}.${kind}: '${name}' is an id without a known model, so references can't be checked.`);
        }
        compiled[kind].add(name);
      }
    }
    if (!compiled.create.size && !compiled.update.size) throw new TenantAIError('CONFIG', `writes.allow.${model} needs create or update fields.`);
    out.set(model, compiled);
  }
  return out;
}

function invalid(message: string): never {
  throw new TenantAIError('INVALID_PLAN', message);
}

const PROPOSAL_KEYS = new Set(['model', 'action', 'id', 'values']);

export interface CheckedProposal {
  model: string;
  kind: 'create' | 'update';
  targetId?: string;
  values: Record<string, string | number | boolean | Date | null>;
}

/** Validate a proposal's shape and values (no database access). */
export function checkProposal(input: unknown, rules: ReadonlyMap<string, CompiledWriteRules>, models: ReadonlyMap<string, SemanticEntity>): CheckedProposal {
  const p = parsePlanInput(input) as Record<string, unknown> | null;
  if (!p || typeof p !== 'object' || Array.isArray(p)) invalid('A proposal is { model, action, id?, values }.');
  for (const k of Object.keys(p)) if (!PROPOSAL_KEYS.has(k)) invalid(`Unknown key '${k.slice(0, 40)}' in the proposal. Allowed: model, action, id, values.`);
  const model = p['model'];
  if (typeof model !== 'string' || !rules.has(model)) invalid(`Changes are allowed on: ${[...rules.keys()].join(', ')}.`);
  const r = rules.get(model)!;
  const kind = p['action'];
  if (kind !== 'create' && kind !== 'update') invalid(`'action' is 'create' or 'update'. (Deleting is not possible.)`);
  const allowed = r[kind];
  if (!allowed.size) invalid(`${model} can't be ${kind}d by the AI.`);
  let targetId: string | undefined;
  if (kind === 'update') {
    if (typeof p['id'] !== 'string' || !p['id'] || p['id'].length > 200) invalid(`'update' needs the record 'id'.`);
    targetId = p['id'];
  } else if (p['id'] !== undefined) {
    invalid(`'create' takes no 'id'.`);
  }
  const values = p['values'];
  if (!values || typeof values !== 'object' || Array.isArray(values) || Object.getPrototypeOf(values) !== Object.prototype) invalid(`'values' is an object of field: value.`);
  const entries = Object.entries(values as Record<string, unknown>);
  if (!entries.length || entries.length > 20) invalid(`'values' needs 1-20 fields.`);
  const out: CheckedProposal['values'] = {};
  const entity = models.get(model)!;
  for (const [name, v] of entries) {
    if (!allowed.has(name)) invalid(`'${name.slice(0, 40)}' can't be ${kind === 'create' ? 'set' : 'changed'} on ${model}. Allowed: ${[...allowed].join(', ')}.`);
    out[name] = compileWriteValue(name, entity.fields.get(name)!.type, v);
  }
  return { model, kind, ...(targetId ? { targetId } : {}), values: out };
}

export function toWriteOp(p: CheckedProposal): WriteOp {
  return p.kind === 'create' ? { kind: 'create', values: p.values } : { kind: 'update', id: p.targetId!, values: p.values };
}

/** JSON-safe copy of values for storage and audit. */
export function jsonValues(values: CheckedProposal['values']): PendingAction['values'] {
  const out: PendingAction['values'] = {};
  for (const [k, v] of Object.entries(values)) out[k] = v instanceof Date ? v.toISOString() : v;
  return out;
}

export function newAction(tenantId: string, userId: string, p: CheckedProposal, expiresInMs: number): PendingAction {
  const now = Date.now();
  return {
    id: randomUUID(),
    tenantId,
    requestedBy: userId,
    model: p.model,
    kind: p.kind,
    ...(p.targetId ? { targetId: p.targetId } : {}),
    values: jsonValues(p.values),
    status: 'pending',
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + expiresInMs).toISOString(),
  };
}

/** What the AI is told after proposing. */
export function proposalMessage(a: PendingAction): string {
  return JSON.stringify({
    type: 'pending_action',
    actionId: a.id,
    status: a.status,
    summary: `${a.kind === 'create' ? 'Create' : 'Update'} ${a.model}${a.targetId ? ` ${a.targetId}` : ''}: ${Object.keys(a.values).join(', ')}`,
    note: 'Nothing has changed yet. A person must approve this change in the app. Tell the user it is waiting for approval.',
  });
}
