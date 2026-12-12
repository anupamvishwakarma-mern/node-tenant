import { TenantAIError } from './errors.js';
import {
  AGGREGATE_FNS,
  FILTER_OPS,
  type AggregateFn,
  type CompiledFilter,
  type CompiledInclude,
  type CompiledQuery,
  type FieldType,
  type FilterOp,
  type SemanticEntity,
} from './types.js';

export interface ResolvedLimits {
  maxRows: number;
  maxJoinDepth: number;
  maxGroupBy: number;
  timeoutMs: number;
  maxFilters: number;
  maxIterations: number;
}

/** Max length of one string value (filters). */
export const MAX_STRING_VALUE = 500;
/** Max items in an `in` list. */
export const MAX_IN_VALUES = 50;
/** Max size of a plan as JSON text. */
export const MAX_PLAN_BYTES = 10_000;

const PLAN_KEYS = new Set(['model', 'filters', 'select', 'sortBy', 'limit', 'count', 'aggregate', 'groupBy', 'include']);
const FILTER_KEYS = new Set(['field', 'op', 'value']);
const SORT_KEYS = new Set(['field', 'direction']);
const AGG_KEYS = new Set(['fn', 'field']);
const ISO_DATE = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?(Z|[+-]\d{2}:?\d{2})?)?$/;

export interface ValidationResult {
  query: CompiledQuery;
  /** `limit` was larger than maxRows and got capped. */
  capped: boolean;
}

function invalid(message: string): never {
  throw new TenantAIError('INVALID_PLAN', message);
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  if (v === null || typeof v !== 'object' || Array.isArray(v)) return false;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
}

function onlyKeys(obj: Record<string, unknown>, allowed: Set<string>, where: string): void {
  for (const key of Object.keys(obj)) {
    if (!allowed.has(key)) {
      invalid(`Unknown key '${safe(key)}' in ${where}. Allowed keys: ${[...allowed].join(', ')}.`);
    }
  }
}

/** Echo user input in errors without letting it grow the message. */
function safe(v: unknown): string {
  const s = typeof v === 'string' ? v : JSON.stringify(v) ?? String(v);
  return s.length > 60 ? `${s.slice(0, 60)}…` : s;
}

/** Parse tool arguments (object or JSON string) with a size cap. */
export function parsePlanInput(input: unknown): unknown {
  if (typeof input === 'string') {
    if (input.length > MAX_PLAN_BYTES) invalid(`Plan is too large (max ${MAX_PLAN_BYTES} characters).`);
    try {
      return JSON.parse(input) as unknown;
    } catch {
      invalid('Plan is not valid JSON.');
    }
  }
  let size = 0;
  try {
    size = JSON.stringify(input)?.length ?? 0;
  } catch {
    invalid('Plan must be plain JSON data.');
  }
  if (size > MAX_PLAN_BYTES) invalid(`Plan is too large (max ${MAX_PLAN_BYTES} characters).`);
  return input;
}

/**
 * Validate an AI plan against the semantic model (S6) and apply limits (S7).
 * Returns a CompiledQuery or throws TenantAIError('INVALID_PLAN') with a message the AI can use.
 */
export function validatePlan(
  input: unknown,
  models: ReadonlyMap<string, SemanticEntity>,
  limits: ResolvedLimits,
): ValidationResult {
  const plan = parsePlanInput(input);
  if (!isPlainObject(plan)) invalid('Plan must be a JSON object like { "model": "User", "filters": [...] }.');
  onlyKeys(plan, PLAN_KEYS, 'the plan');

  // ── model ────────────────────────────────────────────────────────────────
  if (typeof plan['model'] !== 'string') invalid(`'model' is required. Models: ${[...models.keys()].join(', ')}.`);
  const entity = models.get(plan['model']);
  if (!entity) invalid(`Unknown model '${safe(plan['model'])}'. Models: ${[...models.keys()].join(', ')}.`);

  const field = (name: unknown, purpose: string, opts: { allowRedacted?: boolean } = {}) => {
    if (typeof name !== 'string') invalid(`${purpose}: field name must be a string.`);
    const f = entity.fields.get(name);
    if (!f) invalid(`Unknown field '${safe(name)}' on ${entity.name}. Fields: ${[...entity.fields.keys()].join(', ')}.`);
    if (f.redacted && !opts.allowRedacted) {
      invalid(`Field '${name}' on ${entity.name} is redacted: it can be selected (masked) but not used in ${purpose}.`);
    }
    return f;
  };

  // ── filters ──────────────────────────────────────────────────────────────
  const filters: CompiledFilter[] = [];
  const rawFilters = plan['filters'];
  if (rawFilters !== undefined) {
    if (!Array.isArray(rawFilters)) invalid(`'filters' must be an array of { field, op, value }.`);
    if (rawFilters.length > limits.maxFilters) invalid(`Too many filters (max ${limits.maxFilters}).`);
    for (const raw of rawFilters as unknown[]) {
      if (!isPlainObject(raw)) invalid(`Each filter must be an object { field, op, value }.`);
      onlyKeys(raw, FILTER_KEYS, 'a filter');
      const f = field(raw['field'], 'filters');
      const op = raw['op'];
      if (typeof op !== 'string' || !(FILTER_OPS as readonly string[]).includes(op)) {
        invalid(`Unknown operator '${safe(op)}'. Operators: ${FILTER_OPS.join(', ')}.`);
      }
      if (!('value' in raw)) invalid(`Filter on '${f.name}' needs a 'value'.`);
      filters.push({ field: f.name, type: f.type, op: op as FilterOp, value: compileValue(f.name, f.type, op as FilterOp, raw['value']) });
    }
  }

  // ── output shape ─────────────────────────────────────────────────────────
  const wantsCount = plan['count'];
  if (wantsCount !== undefined && typeof wantsCount !== 'boolean') invalid(`'count' must be true or false.`);

  let aggregate: { fn: AggregateFn; field: string } | undefined;
  if (plan['aggregate'] !== undefined) {
    const a = plan['aggregate'];
    if (!isPlainObject(a)) invalid(`'aggregate' must be { fn, field }.`);
    onlyKeys(a, AGG_KEYS, 'aggregate');
    if (typeof a['fn'] !== 'string' || !(AGGREGATE_FNS as readonly string[]).includes(a['fn'])) {
      invalid(`Unknown aggregate function '${safe(a['fn'])}'. Use: ${AGGREGATE_FNS.join(', ')}.`);
    }
    const f = field(a['field'], 'aggregate');
    const fn = a['fn'] as AggregateFn;
    const ok = f.type === 'number' || ((fn === 'min' || fn === 'max') && f.type === 'date');
    if (!ok) invalid(`Can't ${fn} '${f.name}' (type ${f.type}). ${fn} needs a number field${fn === 'min' || fn === 'max' ? ' or a date field' : ''}.`);
    aggregate = { fn, field: f.name };
  }

  const groupBy: string[] = [];
  if (plan['groupBy'] !== undefined) {
    const g = plan['groupBy'];
    if (!Array.isArray(g) || g.length === 0) invalid(`'groupBy' must be a non-empty array of field names.`);
    if (g.length > limits.maxGroupBy) invalid(`Too many groupBy fields (max ${limits.maxGroupBy}).`);
    for (const name of g as unknown[]) {
      const f = field(name, 'groupBy');
      if (groupBy.includes(f.name)) invalid(`groupBy lists '${f.name}' twice.`);
      groupBy.push(f.name);
    }
  }

  const mode: CompiledQuery['mode'] = groupBy.length > 0 ? 'group' : aggregate ? 'aggregate' : wantsCount ? 'count' : 'rows';
  if (mode === 'aggregate' && wantsCount) invalid(`Use either 'count' or 'aggregate', not both (or add 'groupBy').`);

  // ── select ───────────────────────────────────────────────────────────────
  let select: string[] = [...entity.fields.keys()];
  if (plan['select'] !== undefined) {
    if (mode !== 'rows') invalid(`'select' can't be combined with count, aggregate or groupBy.`);
    const s = plan['select'];
    if (!Array.isArray(s) || s.length === 0) invalid(`'select' must be a non-empty array of field names.`);
    select = [];
    for (const name of s as unknown[]) {
      const f = field(name, 'select', { allowRedacted: true });
      if (!select.includes(f.name)) select.push(f.name);
    }
  }
  if (mode !== 'rows') select = [];

  // ── sort ─────────────────────────────────────────────────────────────────
  const sort: CompiledQuery['sort'] = [];
  if (plan['sortBy'] !== undefined) {
    if (mode === 'count' || mode === 'aggregate') invalid(`'sortBy' can't be combined with count or aggregate.`);
    const raw = Array.isArray(plan['sortBy']) ? (plan['sortBy'] as unknown[]) : [plan['sortBy']];
    if (raw.length > 2) invalid(`Sort by at most 2 fields.`);
    for (const s of raw) {
      if (!isPlainObject(s)) invalid(`'sortBy' must be { field, direction }.`);
      onlyKeys(s, SORT_KEYS, 'sortBy');
      const dir = s['direction'] ?? 'asc';
      if (dir !== 'asc' && dir !== 'desc') invalid(`sortBy direction must be 'asc' or 'desc'.`);
      const f = field(s['field'], 'sortBy');
      if (mode === 'group' && !groupBy.includes(f.name)) invalid(`With groupBy, sort only by a groupBy field (groups are sorted by count otherwise).`);
      sort.push({ field: f.name, direction: dir });
    }
  }

  // ── limit (capped, never rejected for being too big) ─────────────────────
  let limit = limits.maxRows;
  let capped = false;
  if (plan['limit'] !== undefined) {
    const l = plan['limit'];
    if (typeof l !== 'number' || !Number.isInteger(l) || l < 1) invalid(`'limit' must be a whole number ≥ 1.`);
    if (mode === 'count' || mode === 'aggregate') invalid(`'limit' can't be combined with count or aggregate.`);
    if (l > limits.maxRows) capped = true;
    limit = Math.min(l, limits.maxRows);
  }

  // ── include (joins) ──────────────────────────────────────────────────────
  const include: CompiledInclude[] = [];
  if (plan['include'] !== undefined) {
    if (mode !== 'rows') invalid(`'include' can't be combined with count, aggregate or groupBy.`);
    const inc = plan['include'];
    if (!Array.isArray(inc)) invalid(`'include' must be an array of relation names, e.g. ["user"] or ["order.user"].`);
    for (const path of inc as unknown[]) {
      if (typeof path !== 'string' || path.length === 0) invalid(`'include' entries must be relation names.`);
      const parts = path.split('.');
      if (parts.length > limits.maxJoinDepth) invalid(`Include '${safe(path)}' is ${parts.length} levels deep (max ${limits.maxJoinDepth}).`);
      let level = include;
      let current: SemanticEntity = entity;
      for (const part of parts) {
        const rel = current.relations.get(part);
        if (!rel) {
          const names = [...current.relations.keys()];
          invalid(`Unknown relation '${safe(part)}' on ${current.name}. Relations: ${names.length ? names.join(', ') : '(none)'}.`);
        }
        const target = models.get(rel.target)!;
        let node = level.find((n) => n.relation === rel.name);
        if (!node) {
          node = { relation: rel.name, target: target.name, kind: rel.kind, select: [...target.fields.keys()], children: [] };
          level.push(node);
        }
        level = node.children;
        current = target;
      }
    }
  }

  return {
    query: { model: entity.name, mode, filters, select, sort, limit, aggregate, groupBy, include },
    capped,
  };
}

/** Type-check a filter value. Objects are ALWAYS rejected (blocks `{ "$ne": null }` injection). */
/** Phase 6: check one value for a write (same rules as an `eq` filter value). */
export function compileWriteValue(name: string, type: FieldType, value: unknown): string | number | boolean | Date | null {
  return compileValue(name, type, 'eq', value) as string | number | boolean | Date | null;
}

function compileValue(name: string, type: FieldType, op: FilterOp, value: unknown): CompiledFilter['value'] {
  if (op === 'in') {
    if (!Array.isArray(value) || value.length === 0) invalid(`'in' on '${name}' needs a non-empty array.`);
    if (value.length > MAX_IN_VALUES) invalid(`'in' on '${name}' has too many values (max ${MAX_IN_VALUES}).`);
    return value.map((v) => scalar(name, type, v, false)) as Array<string | number | boolean | Date>;
  }
  if (op === 'contains') {
    if (type !== 'string') invalid(`'contains' works on text fields only; '${name}' is ${type}.`);
    if (typeof value !== 'string' || value.length === 0) invalid(`'contains' on '${name}' needs a non-empty string.`);
  }
  if (value === null) {
    if (op !== 'eq' && op !== 'ne') invalid(`null only works with 'eq' / 'ne'.`);
    return null;
  }
  if ((op === 'gt' || op === 'gte' || op === 'lt' || op === 'lte') && (type === 'boolean' || type === 'id')) {
    invalid(`'${op}' doesn't work on ${type} field '${name}'. Use eq, ne or in.`);
  }
  return scalar(name, type, value, op === 'contains');
}

function scalar(name: string, type: FieldType, v: unknown, isContains: boolean): string | number | boolean | Date {
  if (v === null || typeof v === 'object') {
    invalid(`Value for '${name}' must be a plain ${type === 'date' ? 'ISO date string' : type}, not an object or list.`);
  }
  switch (type) {
    case 'number':
      if (typeof v !== 'number' || !Number.isFinite(v)) invalid(`Value for '${name}' must be a number (got ${typeof v}).`);
      return v;
    case 'boolean':
      if (typeof v !== 'boolean') invalid(`Value for '${name}' must be true or false (got ${typeof v}).`);
      return v;
    case 'date': {
      if (typeof v !== 'string' || !ISO_DATE.test(v)) invalid(`Value for '${name}' must be an ISO date string like "2026-01-31".`);
      const d = new Date(v);
      if (Number.isNaN(d.getTime())) invalid(`Value for '${name}' is not a real date.`);
      return d;
    }
    case 'string':
    case 'id':
      if (typeof v !== 'string') invalid(`Value for '${name}' must be a string (got ${typeof v}).`);
      if (v.length > MAX_STRING_VALUE) invalid(`Value for '${name}' is too long (max ${MAX_STRING_VALUE} characters).`);
      if (isContains && v.length === 0) invalid(`'contains' needs a non-empty string.`);
      return v;
  }
}
