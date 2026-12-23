/**
 * Phase 4 — business definitions: named, reusable filters written by the app owner.
 *
 *   definitions: {
 *     'active user': 'User where lastLoginAt in last 30 days',
 *     'big paid order': 'Order where amount >= 100 and status = "paid"',
 *     'vip': { model: 'Customer', filters: [{ field: 'tier', op: 'eq', value: 'gold' }] },
 *   }
 *
 * A definition compiles to ordinary plan filters. It can't add raw queries, other tenants,
 * hidden fields or anything the plan format itself can't express: every definition is checked
 * with validatePlan() at startup (CONFIG error) and the expanded plan is validated again on
 * every call, with the usual limits, permissions and audit.
 */
import { TenantAIError } from './errors.js';
import { FILTER_OPS, type FilterOp, type SemanticEntity } from './types.js';
import { parsePlanInput, validatePlan, type ResolvedLimits } from './validate.js';

export interface DefinitionFilter {
  field: string;
  op: FilterOp;
  value: string | number | boolean | null | Array<string | number | boolean>;
}

/** Object form of a definition. */
export interface DefinitionObject {
  model: string;
  filters: DefinitionFilter[];
  /** Shown to the AI. Default: the source text. */
  description?: string;
}

export type DefinitionInput = string | DefinitionObject;

interface StoredFilter {
  field: string;
  op: FilterOp;
  value: DefinitionFilter['value'];
  /** 'in last N days' → value is computed at query time: now - ms. */
  relativeMs?: number;
}

export interface CompiledDefinition {
  name: string;
  model: string;
  description: string;
  filters: StoredFilter[];
}

const NAME = /^[A-Za-z0-9][A-Za-z0-9 _-]{0,59}$/;
const MAX_DEFINITIONS = 50;
const UNIT_MS: Record<string, number> = { minute: 60_000, hour: 3_600_000, day: 86_400_000, week: 604_800_000, month: 2_592_000_000 };
const OPS: Record<string, FilterOp> = { '=': 'eq', '==': 'eq', '!=': 'ne', '<>': 'ne', '>': 'gt', '>=': 'gte', '<': 'lt', '<=': 'lte', contains: 'contains' };

function fail(name: string, message: string): never {
  throw new TenantAIError('CONFIG', `definitions: '${name}': ${message}`);
}

/** Split on a keyword outside quotes (case-insensitive, whole word). */
function splitOutsideQuotes(text: string, word: string): string[] {
  const parts: string[] = [];
  let quote: string | null = null;
  let start = 0;
  const re = new RegExp(`^\\s+${word}\\s+`, 'i');
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quote) {
      if (c === quote) quote = null;
      continue;
    }
    if (c === '"' || c === "'") {
      quote = c;
      continue;
    }
    const m = re.exec(text.slice(i));
    if (m) {
      parts.push(text.slice(start, i));
      i += m[0].length - 1;
      start = i + 1;
    }
  }
  if (quote) throw new Error('a quote is not closed');
  parts.push(text.slice(start));
  return parts.map((p) => p.trim());
}

function parseValue(token: string): string | number | boolean | null {
  const t = token.trim();
  if (/^"(.*)"$|^'(.*)'$/s.test(t)) return t.slice(1, -1);
  if (/^-?\d+(\.\d+)?$/.test(t)) return Number(t);
  if (/^true$/i.test(t)) return true;
  if (/^false$/i.test(t)) return false;
  if (/^null$/i.test(t)) return null;
  if (/^[\w.:+-]+$/.test(t)) return t; // bare word or ISO date
  throw new Error(`can't read the value ${t.length > 40 ? `${t.slice(0, 40)}…` : t} (quote text values)`);
}

/** `<field> <op> <value>` and the special forms. */
function parseCondition(cond: string): StoredFilter {
  let m = /^(\w+)\s+(not\s+)?in\s+(?:the\s+)?last\s+(\d{1,4})\s+(minute|hour|day|week|month)s?$/i.exec(cond);
  if (m) {
    const ms = Number(m[3]) * UNIT_MS[m[4]!.toLowerCase()]!;
    return { field: m[1]!, op: m[2] ? 'lt' : 'gte', value: null, relativeMs: ms };
  }
  m = /^(\w+)\s+is\s+(not\s+)?null$/i.exec(cond);
  if (m) return { field: m[1]!, op: m[2] ? 'ne' : 'eq', value: null };
  m = /^(\w+)\s+in\s*\((.*)\)$/is.exec(cond);
  if (m) {
    const items = splitOutsideQuotes(m[2]!.replace(/,/g, ' , '), ',').filter(Boolean).map(parseValue);
    if (!items.length || items.some((v) => v === null)) throw new Error(`'in (...)' needs a list of values`);
    return { field: m[1]!, op: 'in', value: items as Array<string | number | boolean> };
  }
  m = /^(\w+)\s*(>=|<=|!=|<>|==|=|>|<|\bcontains\b)\s*(.+)$/is.exec(cond);
  if (m) return { field: m[1]!, op: OPS[m[2]!.toLowerCase()]!, value: parseValue(m[3]!) };
  throw new Error(`can't read the condition '${cond.length > 60 ? `${cond.slice(0, 60)}…` : cond}'`);
}

function parseText(name: string, text: string): Omit<CompiledDefinition, 'name'> {
  if (text.length > 500) fail(name, 'too long (max 500 characters).');
  const m = /^\s*(\w+)\s+where\s+(.+)$/is.exec(text);
  if (!m) fail(name, `write it as '<Model> where <field> <op> <value> and ...'.`);
  try {
    if (splitOutsideQuotes(m[2]!, 'or').length > 1) throw new Error(`only 'and' is supported (make two definitions instead of 'or')`);
    const filters = splitOutsideQuotes(m[2]!, 'and').map(parseCondition);
    return { model: m[1]!, filters, description: text.trim() };
  } catch (err) {
    if (err instanceof TenantAIError) throw err;
    fail(name, `${(err as Error).message}.`);
  }
}

function resolveFilters(def: CompiledDefinition, now: number): DefinitionFilter[] {
  return def.filters.map((f) => ({ field: f.field, op: f.op, value: f.relativeMs !== undefined ? new Date(now - f.relativeMs).toISOString() : f.value }));
}

/** Parse and check every definition at startup. Throws CONFIG on any problem. */
export function compileDefinitions(
  input: Record<string, DefinitionInput> | undefined,
  models: ReadonlyMap<string, SemanticEntity>,
  limits: ResolvedLimits,
): Map<string, CompiledDefinition> {
  const out = new Map<string, CompiledDefinition>();
  if (input === undefined) return out;
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new TenantAIError('CONFIG', 'definitions must be an object: { name: "Model where ..." }.');
  const entries = Object.entries(input);
  if (entries.length > MAX_DEFINITIONS) throw new TenantAIError('CONFIG', `Too many definitions (max ${MAX_DEFINITIONS}).`);
  for (const [name, def] of entries) {
    if (!NAME.test(name)) fail(name, 'names use letters, digits, spaces, - and _ (max 60).');
    let parsed: Omit<CompiledDefinition, 'name'>;
    if (typeof def === 'string') {
      parsed = parseText(name, def);
    } else if (def && typeof def === 'object' && typeof def.model === 'string' && Array.isArray(def.filters)) {
      for (const f of def.filters) {
        if (!f || typeof f.field !== 'string' || !(FILTER_OPS as readonly string[]).includes(f.op)) fail(name, 'each filter is { field, op, value }.');
      }
      parsed = {
        model: def.model,
        filters: def.filters.map((f) => ({ field: f.field, op: f.op, value: f.value })),
        description: typeof def.description === 'string' ? def.description.slice(0, 300) : `${def.model} where ${def.filters.map((f) => `${f.field} ${f.op} ${JSON.stringify(f.value)}`).join(' and ')}`,
      };
    } else {
      fail(name, `must be a string ('Model where ...') or { model, filters }.`);
    }
    if (!models.has(parsed.model)) fail(name, `model '${parsed.model}' is not in models: [...] (or it is hidden).`);
    const compiled: CompiledDefinition = { name, ...parsed };
    // The same checks as an AI plan: unknown/hidden/redacted/tenant fields, operators, value types.
    try {
      validatePlan({ model: compiled.model, filters: resolveFilters(compiled, Date.now()), count: true }, models, { ...limits, maxFilters: Math.max(limits.maxFilters, 10) });
    } catch (err) {
      fail(name, (err as Error).message.replace('[tenant-ai] ', ''));
    }
    out.set(name, compiled);
  }
  return out;
}

/**
 * If the plan names a definition, return a plain plan with the definition's filters added
 * (AND). The result still goes through validatePlan(). Also returns the name for the audit.
 */
export function expandDefinition(
  input: unknown,
  definitions: ReadonlyMap<string, CompiledDefinition>,
  now = Date.now(),
): { plan: unknown; definition?: string; extraFilters: number } {
  const plan = parsePlanInput(input);
  if (!plan || typeof plan !== 'object' || Array.isArray(plan) || !('definition' in plan)) return { plan, extraFilters: 0 };
  const { definition: name, ...rest } = plan as Record<string, unknown>;
  const names = [...definitions.keys()];
  if (typeof name !== 'string' || !definitions.has(name)) {
    throw new TenantAIError(
      'INVALID_PLAN',
      names.length ? `Unknown definition. Definitions: ${names.map((n) => `'${n}'`).join(', ')}.` : 'There are no saved definitions; use filters instead.',
    );
  }
  const def = definitions.get(name)!;
  if (rest['model'] !== undefined && rest['model'] !== def.model) {
    throw new TenantAIError('INVALID_PLAN', `Definition '${name}' is about ${def.model}; use model '${def.model}' or leave model out.`);
  }
  const own = rest['filters'];
  const filters = [...resolveFilters(def, now), ...(Array.isArray(own) ? own : own === undefined ? [] : [own])];
  return { plan: { ...rest, model: def.model, filters }, definition: name, extraFilters: def.filters.length };
}
