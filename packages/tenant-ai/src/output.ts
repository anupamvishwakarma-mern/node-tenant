import { scrubText, type PiiPattern } from './redact.js';
import type { CompiledInclude, ExecutorResult, SemanticEntity } from './types.js';

/** How values are cleaned on their way out (S10, Phase 3). */
export interface OutputPolicy {
  tenantId: string;
  /** 'hash' strategy: keyed, tenant-bound HMAC. */
  hash: (tenantId: string, value: unknown) => string;
  /** Free-text PII patterns to replace (empty = off). */
  patterns: readonly PiiPattern[];
  /** Out: redacted fields that ran (`User.email`). */
  redacted: Set<string>;
  /** Out: PII found in free text (`Product.notes:email`). */
  pii: Set<string>;
}

/** Masked value for redacted fields (S10). */
export const REDACTED = '[redacted]';
/** Long text is cut before it reaches the LLM. */
export const MAX_OUTPUT_STRING = 1000;

/**
 * Keep ONLY allowed fields (S10) and make values JSON-safe. Runs on every executor result,
 * even though executors already select only visible fields (defense in depth).
 * Records which redacted fields were masked in `redactedSeen`.
 */
export function filterResult(
  result: ExecutorResult,
  entity: SemanticEntity,
  select: string[],
  include: CompiledInclude[],
  models: ReadonlyMap<string, SemanticEntity>,
  policy: OutputPolicy,
): ExecutorResult {
  switch (result.mode) {
    case 'rows':
      return { mode: 'rows', rows: result.rows.map((r) => filterRow(r, entity, select, include, models, policy)) };
    case 'count':
      return { mode: 'count', count: Number(result.count) };
    case 'aggregate':
      return { mode: 'aggregate', value: clean(plain(result.value), `${entity.name}.aggregate`, policy) as number | string | null };
    case 'group':
      return {
        mode: 'group',
        groups: result.groups.map((g) => {
          const key: Record<string, unknown> = {};
          for (const [k, v] of Object.entries(g.key)) {
            const f = entity.fields.get(k);
            if (!f) continue; // only groupBy fields that are visible (validated already)
            key[k] = clean(plain(v), `${entity.name}.${k}`, policy);
          }
          const out: { key: Record<string, unknown>; count: number; value?: number | string | null } = { key, count: Number(g.count) };
          if (g.value !== undefined) out.value = plain(g.value) as number | string | null;
          return out;
        }),
      };
  }
}

function filterRow(
  row: Record<string, unknown>,
  entity: SemanticEntity,
  select: string[],
  include: CompiledInclude[],
  models: ReadonlyMap<string, SemanticEntity>,
  policy: OutputPolicy,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const name of select) {
    const f = entity.fields.get(name);
    if (!f) continue;
    const v = row[name];
    if (v === undefined) continue;
    if (f.redacted) {
      policy.redacted.add(`${entity.name}.${name}`);
      const strategy = f.strategy ?? 'mask';
      if (strategy === 'drop') continue; // the key is not sent at all
      out[name] = v === null ? null : strategy === 'hash' ? policy.hash(policy.tenantId, plain(v)) : REDACTED;
    } else {
      out[name] = clean(plain(v), `${entity.name}.${name}`, policy);
    }
  }
  for (const inc of include) {
    const target = models.get(inc.target);
    if (!target) continue;
    // Defense in depth: never let a joined record replace a field that redaction masked or dropped.
    if (entity.fields.get(inc.relation)?.redacted || entity.hiddenFields.has(inc.relation)) continue;
    const v = row[inc.relation];
    const one = (x: unknown) =>
      x && typeof x === 'object' ? filterRow(x as Record<string, unknown>, target, inc.select, inc.children, models, policy) : null;
    out[inc.relation] = inc.kind === 'many' ? (Array.isArray(v) ? v.map(one).filter(Boolean) : []) : one(v);
  }
  return out;
}

/** PII scan + length cut for a knowledge passage. */
export function scrubPassage(text: string, where: string, policy: OutputPolicy): string {
  return clean(plain(text), where, policy) as string;
}

/** Free-text PII scan on string values (and strings inside arrays). */
function clean(v: unknown, where: string, policy: OutputPolicy): unknown {
  if (typeof v === 'string') {
    // Scan FIRST, cut afterwards: cutting first would leave half an email that no pattern matches.
    if (!policy.patterns.length) return cut(v);
    const found = new Set<PiiPattern>();
    const out = scrubText(v, policy.patterns, found);
    for (const kind of found) policy.pii.add(`${where}:${kind}`);
    return cut(out);
  }
  if (Array.isArray(v)) return v.map((x) => clean(x, where, policy));
  return v;
}

const cut = (s: string) => (s.length > MAX_OUTPUT_STRING ? `${s.slice(0, MAX_OUTPUT_STRING)}…` : s);

/** Date → ISO, ObjectId/Decimal → string/number, BigInt → number or string. Cutting is clean()'s job. */
export function plain(v: unknown): unknown {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v.toISOString();
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'boolean') return v;
  if (typeof v === 'bigint') return Number.isSafeInteger(Number(v)) ? Number(v) : v.toString();
  if (Array.isArray(v)) return v.map(plain);
  if (typeof v === 'object') {
    const o = v as { _bsontype?: string; toHexString?: () => string; toNumber?: () => number; toString(): string };
    if (o._bsontype === 'ObjectId' || o._bsontype === 'ObjectID') return o.toHexString ? o.toHexString() : o.toString();
    if (o._bsontype === 'Decimal128') return Number(o.toString());
    if (typeof o.toNumber === 'function') return o.toNumber(); // Prisma Decimal
    // A nested object of an unsupported type never reaches here (discovery hides it).
    return null;
  }
  return null;
}
