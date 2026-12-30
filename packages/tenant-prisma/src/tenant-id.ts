import { TenantContextManager, registerTenantDataCleaner } from '@node-tenant/tenant-core';
import { readRelations, type Relation } from './relations.js';

// ─────────────────────────────────────────────────────────────────────────────
// Strategy 'tenantId' — one shared database, every tenant table has a tenantId column.
// Implemented as a Prisma Client Extension ($extends + $allOperations), so EVERY
// operation is scoped (incl. findUnique*, upsert, createManyAndReturn) and it also
// applies to the `tx` client of interactive transactions.
// ─────────────────────────────────────────────────────────────────────────────

export interface TenantIdClientOptions {
  /** Column that stores the tenant id. Default: `'tenantId'`. */
  field?: string;
  /**
   * Extra models to treat as global (never scoped), e.g. `['Country']`.
   * Models without the field are global automatically, and so are the control-layer
   * tables of tenant-storage-prisma (`CONTROL_LAYER_MODELS`) even though some have a `tenantId` column.
   */
  exclude?: string[];
  /**
   * Delete this client's tenant rows on `tenant.deleteTenant(id, { deleteData: true })`.
   * Default: `true`. Child tables (holding foreign keys) are deleted first.
   */
  deleteWithTenant?: boolean;
}

type AnyRecord = Record<string, any>;

/** Tables of tenant-storage-prisma (the tenant list itself). Never scoped, never deleted by deleteData. */
export const CONTROL_LAYER_MODELS: readonly string[] = [
  'Tenant', 'TenantOrganization', 'TenantDomain', 'TenantRelationship', 'ResourceShare', 'AuditLog',
];
type FieldMeta = { name: string; kind: string; type: string; isList?: boolean; relationFromFields?: string[]; relationToFields?: string[] };
type ModelMeta = { fields: FieldMeta[] };

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

const WHERE_OPS = new Set([
  'findMany', 'findFirst', 'findFirstOrThrow', 'findUnique', 'findUniqueOrThrow',
  'count', 'aggregate', 'groupBy', 'update', 'updateMany', 'updateManyAndReturn', 'delete', 'deleteMany', 'upsert',
]);

function tenantIdOrThrow(op: string): string {
  const ctx = TenantContextManager.current();
  if (!ctx) {
    throw new Error(
      `[tenant-prisma] ${op} ran without a tenant context. ` +
        'Run it inside tenant.middleware() / tenant.runAsTenant(), or list the model in `exclude`.',
    );
  }
  return ctx.id;
}

/**
 * Wrap a PrismaClient so every query on a tenant table is limited to the current tenant.
 *
 * ```ts
 * const db = createTenantIdClient(new PrismaClient());
 * await db.user.findMany(); // WHERE tenantId = <current tenant>
 * ```
 */
export function createTenantIdClient<T>(prisma: T, options: TenantIdClientOptions = {}): T {
  // The same client and options give the same scoped client: each one also registers a data cleaner.
  const key = JSON.stringify([options.field, options.exclude, options.deleteWithTenant]);
  let byOptions = created.get(prisma as object);
  if (!byOptions) created.set(prisma as object, (byOptions = new Map()));
  let client = byOptions.get(key);
  if (!client) byOptions.set(key, (client = buildTenantIdClient(prisma, options)));
  anyClientCreated = true;
  return client as T;
}

const created = new WeakMap<object, Map<string, unknown>>();
let anyClientCreated = false;

// deleteTenant(id, { deleteData: true }) before any scoped client exists (e.g. a worker script) would
// delete no rows and still remove the tenant. Registered on import, so it runs before anything is deleted.
registerTenantDataCleaner((tenant) => {
  if (tenant.strategy !== 'tenantId') {
    console.warn(
      `[tenant-prisma] deleteData does not drop the schema / database of tenant "${tenant.slug}". ` +
        'Drop it yourself before the slug is used again.',
    );
  } else if (!anyClientCreated) {
    throw new Error(
      '[tenant-prisma] deleteData can\'t delete this tenant\'s rows: no scoped client exists in this process. ' +
        'Call createTenantIdClient(prisma) at startup, then delete the tenant again.',
    );
  }
});

function buildTenantIdClient<T>(prisma: T, options: TenantIdClientOptions): T {
  const field = options.field ?? 'tenantId';
  const exclude = new Set([...CONTROL_LAYER_MODELS, ...(options.exclude ?? [])]);
  const base = prisma as AnyRecord;

  const models = base['_runtimeDataModel']?.models as Record<string, ModelMeta> | undefined;
  if (!models) {
    throw new Error('[tenant-prisma] Could not read the Prisma data model. Pass a PrismaClient instance (Prisma >= 5).');
  }
  const scoped = new Set(
    Object.entries(models)
      .filter(([name, m]) => !exclude.has(name) && m.fields.some((f) => f.kind === 'scalar' && f.name === field))
      .map(([name]) => name),
  );
  if (scoped.size === 0) {
    throw new Error(
      `[tenant-prisma] no model has a "${field}" field. Check the \`field\` option (typo?) — refusing to create an unscoped client.`,
    );
  }
  const relations = readRelations(base, models);
  const relationsOf = (model: string) => relations.get(model) ?? new Map<string, Relation>();

  // ── guards ──────────────────────────────────────────────────────────────
  const refuse = (msg: string) => new Error(`[tenant-prisma] Refusing ${msg}`);

  function guardScalar(value: unknown, tenantId: string, where: string) {
    if (value === undefined) return;
    const v = value && typeof value === 'object' && 'set' in (value as AnyRecord) ? (value as AnyRecord)['set'] : value;
    if (String(v) !== tenantId) throw refuse(`to write ${field}=${String(v)} in ${where} while the current tenant is ${tenantId}.`);
  }

  /** One operation: its tenant, the client to check with, and the foreign keys to check before it runs. */
  type Op = {
    /** Throws without a tenant context. Lazy: a query that only touches global tables needs none. */
    tenantId: () => string;
    client: AnyRecord;
    /** `model.columns` → the keys that must not belong to another tenant. */
    refs: Map<string, { model: string; keys: Map<string, AnyRecord> }>;
  };
  /** The row whose data is written: a new one, one we can look up, or (deeper levels) one we cannot. */
  type Parent = { new: true } | { where: AnyRecord } | undefined;
  /** Is this filter value exactly the current tenant? `id`, `{ equals: id }` or `{ in: [id] }`. */
  const meansMe = (value: any, id: string): boolean => {
    if (value === undefined) return true;
    if (value === null || typeof value !== 'object') return String(value) === id;
    const ops = Object.entries(value).filter(([, v]) => v !== undefined);
    if (ops.length !== 1) return false;
    const [how, v] = ops[0]!;
    return how === 'equals' ? String(v) === id : how === 'in' && Array.isArray(v) && v.length > 0 && v.every((x) => String(x) === id);
  };
  /**
   * Limit a filter to the current tenant. A filter that asks for another tenant throws: replacing the
   * value would run the query, for example a delete, on the current tenant's rows.
   */
  const own = (where: unknown, op: Op): AnyRecord => {
    const w = where && typeof where === 'object' ? (where as AnyRecord) : {};
    const id = op.tenantId();
    // also inside a compound key: { tenantId_email: { tenantId, email } }
    const compound = Object.entries(w).filter(([k, v]) => k !== field && k.includes(field) && v && typeof v === 'object' && field in v);
    if (![w[field], ...compound.map(([, v]) => v[field])].every((v) => meansMe(v, id))) {
      throw refuse(`a filter on another ${field} while the current tenant is ${id}. Remove ${field} from the filter, or use runAsTenant() for the other tenant.`);
    }
    return { ...w, [field]: id };
  };

  const table = (model: string, op: Op) => op.client[lowerFirst(model)];
  const isMine = (row: AnyRecord, op: Op) => String(row[field]) === op.tenantId();

  async function assertOwned(model: string, where: AnyRecord, op: Op, how: string) {
    op.tenantId();
    const row = await table(model, op).findUnique({ where, select: { [field]: true } });
    if (!row || !isMine(row, op)) throw refuse(`to ${how} a ${model} that belongs to another tenant (or does not exist).`);
  }

  /** Foreign keys written as plain columns (`authorId: '…'`) must not point to another tenant's row. */
  async function collectForeignKeys(model: string, data: AnyRecord, op: Op, parent: Parent) {
    for (const rel of relationsOf(model).values()) {
      if (!rel.from.length || !scoped.has(rel.type)) continue;
      const tenantAt = rel.from.indexOf(field);
      if (tenantAt >= 0 && rel.to[tenantAt] === field) continue; // the key contains the tenant: it cannot point elsewhere
      const key: AnyRecord = {};
      const missing: string[] = [];
      let given = false;
      let empty = false;
      rel.from.forEach((column, i) => {
        const raw = data[column];
        const isObject = raw && typeof raw === 'object';
        if (isObject && ['increment', 'decrement', 'multiply', 'divide'].some((k) => k in raw)) {
          throw refuse(`to calculate ${model}.${column}: it links to a ${rel.type}. Write the new value instead.`);
        }
        const value = isObject && 'set' in raw ? raw.set : raw;
        if (column === field) key[rel.to[i]!] = op.tenantId();
        else if (value === undefined) missing.push(column);
        else {
          given = true;
          if (value === null) empty = true;
          else key[rel.to[i]!] = value;
        }
      });
      if (!given || empty) continue; // not written, or no link
      const add = (k: AnyRecord) => {
        const columns = Object.keys(k);
        const id = `${rel.type}.${columns.join()}`;
        const ref = op.refs.get(id) ?? { model: rel.type, keys: new Map() };
        ref.keys.set(columns.map((c) => `${typeof k[c]}:${k[c] instanceof Date ? k[c].toISOString() : String(k[c])}`).join('\u0000'), k);
        op.refs.set(id, ref);
      };
      if (!missing.length || (parent && 'new' in parent)) {
        if (!missing.length) add(key);
        continue;
      }
      // An update of a part of the key: the other part is in the row.
      if (!parent) throw refuse(`to write a part of the key of ${model}.${rel.name} in a nested update. Write all of: ${rel.from.join(', ')}.`);
      const rows: AnyRecord[] = await table(model, op).findMany({
        where: flat(parent.where, model), select: Object.fromEntries(missing.map((c) => [c, true])), distinct: missing,
      });
      for (const row of rows) {
        if (missing.some((c) => row[c] === null)) continue;
        add({ ...key, ...Object.fromEntries(missing.map((c) => [rel.to[rel.from.indexOf(c)]!, row[c]])) });
      }
    }
  }
  /** `{ a_b: { a, b } }` (a compound unique filter) → `{ a, b }`, which every filter accepts. */
  function flat(where: AnyRecord, model: string): AnyRecord {
    const known = new Set(models![model]!.fields.map((f) => f.name));
    const out: AnyRecord = {};
    for (const [k, v] of Object.entries(where ?? {})) {
      const isCompound = v && typeof v === 'object' && !Array.isArray(v) && k.includes('_') && !known.has(k) &&
        !['AND', 'OR', 'NOT'].includes(k) && k.split('_').every((part) => part in v);
      if (isCompound) Object.assign(out, v);
      else out[k] = v;
    }
    return out;
  }
  /**
   * A value that is not found is left to the database: its foreign key refuses it, unless the row
   * is created by this same operation (createMany with parents and children).
   */
  async function checkForeignKeys(op: Op) {
    const SIZE = 2000; // databases limit the number of parameters
    for (const { model, keys } of op.refs.values()) {
      const all = [...keys.values()];
      const columns = Object.keys(all[0]!);
      const size = Math.floor(SIZE / columns.length);
      for (let i = 0; i < all.length; i += size) {
        const part = all.slice(i, i + size);
        const where = columns.length === 1 ? { [columns[0]!]: { in: part.map((k) => k[columns[0]!]) } } : { OR: part };
        const rows: AnyRecord[] = await table(model, op).findMany({ where, select: { [field]: true } });
        if (rows.some((r) => !isMine(r, op))) throw refuse(`to link to a ${model} that belongs to another tenant.`);
      }
    }
  }

  /** The relation that owns the tenant column, e.g. `tenant Tenant @relation(fields: [tenantId], …)`. */
  const tenantRelation = (model: string) =>
    [...relationsOf(model).values()].find((r) => r.from.length === 1 && r.from[0] === field);
  /** The other side of such a relation: its rows get their tenant from the parent row. */
  const givesTenant = (rel: Relation) => rel.inverse?.from.includes(field) ?? false;

  /** Put the current tenant on a new row. */
  function stamp(model: string, out: AnyRecord, op: Op, fromParent: boolean) {
    guardScalar(out[field], op.tenantId(), `${model} create`);
    delete out[field];
    if (fromParent) return; // Prisma takes the column from the parent, and refuses it here
    const rels = [...relationsOf(model).values()].filter((r) => r.from.length && out[r.name] && typeof out[r.name] === 'object');
    const owner = tenantRelation(model);
    if (owner && rels.length) {
      // Prisma does not mix columns and relations in one create, so write the tenant as a relation too.
      out[owner.name] ??= { connect: { [owner.to[0]!]: op.tenantId() } };
    } else if (!rels.some((r) => r.from.includes(field))) out[field] = op.tenantId();
  }

  /** Stamp a create payload (and its nested writes) for `model`. */
  async function prepareCreate(model: string, data: AnyRecord, op: Op, fromParent = false): Promise<AnyRecord> {
    if (!data || typeof data !== 'object') return data;
    const out: AnyRecord = { ...data };
    if (scoped.has(model)) stamp(model, out, op, fromParent);
    await collectForeignKeys(model, out, op, { new: true });
    await prepareNested(model, out, op, { new: true });
    return out;
  }
  /** Guard an update payload (and its nested writes) for `model`. */
  async function prepareUpdate(model: string, data: AnyRecord, op: Op, parent?: Parent): Promise<AnyRecord> {
    if (!data || typeof data !== 'object') return data;
    const out: AnyRecord = { ...data };
    if (scoped.has(model)) guardScalar(out[field], op.tenantId(), `${model} update`);
    await collectForeignKeys(model, out, op, parent);
    await prepareNested(model, out, op, parent);
    return out;
  }

  /** `tenant: { connect }` writes the tenant column. Only the current tenant is allowed. */
  async function guardTenantRelation(model: string, rel: Relation, ops: AnyRecord, op: Op) {
    const at = rel.from.indexOf(field);
    if (at < 0 || !scoped.has(model) || (scoped.has(rel.type) && rel.to[at] === field)) return;
    const column = rel.to[at]!;
    for (const [kind, value] of Object.entries(ops)) {
      if (value === undefined || value === false || kind === 'update') continue;
      if (kind === 'connect') {
        const id = column in value ? value[column] : (await table(rel.type, op).findUnique({ where: value, select: { [column]: true } }))?.[column];
        if (String(id) === op.tenantId()) continue;
      }
      throw refuse(`to change ${field} through ${model}.${rel.name} (${kind}) while the current tenant is ${op.tenantId()}.`);
    }
  }
  const LINKS = new Set(['create', 'createMany', 'connect', 'connectOrCreate', 'upsert', 'set']);
  /** `tenant.update({ data: { accounts: { create } } })`: the parent row decides the tenant, so it must be the current one. */
  async function guardTenantParent(model: string, rel: Relation, ops: AnyRecord, data: AnyRecord, op: Op, parent: Parent) {
    if (!givesTenant(rel) || !scoped.has(rel.type)) return;
    const column = rel.inverse!.to[rel.inverse!.from.indexOf(field)]!;
    if (scoped.has(model) && column === field) return;
    if (ops['disconnect']) throw refuse(`to disconnect ${rel.type} rows from ${model}: it would remove their ${field}.`);
    if (!Object.keys(ops).some((k) => LINKS.has(k) && ops[k] !== undefined)) return;
    const row = !parent ? undefined : 'new' in parent ? data : await table(model, op).findFirst({ where: flat(parent.where, model), select: { [column]: true } });
    if (parent && !('new' in parent) && !row) return; // nothing to update
    if (String(row?.[column]) !== op.tenantId()) throw refuse(`to link ${rel.type} rows to a ${model} that is not the current tenant.`);
  }
  /** One-to-one: linking to a row that another tenant's row already uses would silently unlink that one. */
  async function guardTakeover(model: string, rel: Relation, ops: AnyRecord, op: Op, parent: Parent) {
    if (rel.isList || !rel.inverse || rel.inverse.isList) return;
    const other = { NOT: { [field]: op.tenantId() } };
    const taken = () => refuse(`to link ${model}.${rel.name}: another tenant's row already uses it.`);
    if (scoped.has(model) && !scoped.has(rel.type)) {
      for (const where of [ops['connect'], ops['connectOrCreate']?.where]) {
        if (where && (await table(model, op).findFirst({ where: { [rel.name]: flat(where, rel.type), ...other }, select: { [field]: true } }))) throw taken();
      }
    } else if (!scoped.has(model) && scoped.has(rel.type)) {
      if (!Object.keys(ops).some((k) => LINKS.has(k) && ops[k] !== undefined) || (parent && 'new' in parent)) return;
      if (!parent) throw refuse(`to link ${model}.${rel.name} in a nested write. Do it in its own query.`);
      if (await table(rel.type, op).findFirst({ where: { [rel.inverse.name]: flat(parent.where, model), ...other }, select: { [field]: true } })) throw taken();
    }
  }
  const each = async <V>(value: V | V[], fn: (v: V) => Promise<V>) =>
    Array.isArray(value) ? Promise.all(value.map(fn)) : fn(value);
  /** `{ where?, data }` (as opposed to the data itself, which a to-one update also accepts). */
  const isWrapped = (v: AnyRecord) =>
    v && typeof v['data'] === 'object' && v['data'] !== null && Object.keys(v).every((k) => k === 'where' || k === 'data');

  /** Walk relation fields of a create/update payload. */
  async function prepareNested(model: string, data: AnyRecord, op: Op, parent: Parent) {
    for (const rel of relationsOf(model).values()) {
      const target = rel.type;
      const ops = data[rel.name] as AnyRecord | undefined;
      if (!ops || typeof ops !== 'object') continue;
      const isScoped = scoped.has(target);
      const mine = (where: unknown) => {
        const safe = secureWhere(target, where, op);
        return isScoped ? own(safe, op) : safe;
      };
      await guardTenantRelation(model, rel, ops, op);
      await guardTenantParent(model, rel, ops, data, op, parent);
      if (isScoped || scoped.has(model)) await guardTakeover(model, rel, ops, op, parent);
      const newRow = (v: AnyRecord) => prepareCreate(target, v, op, isScoped && givesTenant(rel));
      const next: AnyRecord = { ...ops };
      for (const [kind, value] of Object.entries(ops)) {
        if (value === undefined) continue;
        switch (kind) {
          case 'create':
            next[kind] = await each(value, (v: AnyRecord) => newRow(v));
            break;
          case 'createMany':
            next[kind] = { ...value, data: await each(value.data, (v: AnyRecord) => newRow(v)) };
            break;
          case 'set':
            if (!isScoped) break;
            // On a global row, `set` would also unlink the rows of every other tenant.
            if (!scoped.has(model)) throw refuse(`\`set\` on ${model}.${rel.name}: it would unlink other tenants' rows. Use connect / disconnect.`);
            await each(value, async (w: AnyRecord) => { await assertOwned(target, w, op, kind); return w; });
            break;
          case 'connect':
            if (isScoped) await each(value, async (w: AnyRecord) => { await assertOwned(target, w, op, kind); return w; });
            next[kind] = await each(value, async (w: AnyRecord) => mine(w));
            break;
          case 'connectOrCreate':
            next[kind] = await each(value, async (v: AnyRecord) => {
              if (isScoped) {
                const row = await op.client[lowerFirst(target)].findUnique({ where: v['where'], select: { [field]: true } });
                if (row && String(row[field]) !== op.tenantId()) throw refuse(`to connect a ${target} that belongs to another tenant.`);
              }
              return { ...v, where: mine(v['where']), create: await newRow(v['create']) };
            });
            break;
          case 'upsert':
            next[kind] = await each(value, async (v: AnyRecord) => ({
              ...v,
              ...(isScoped || v['where'] ? { where: mine(v['where']) } : {}),
              create: await newRow(v['create']),
              update: await prepareUpdate(target, v['update'], op),
            }));
            break;
          case 'update':
          case 'updateMany':
            next[kind] = await each(value, async (v: AnyRecord) => {
              const wrapped = rel.isList || isWrapped(v);
              const payload = await prepareUpdate(target, wrapped ? v['data'] : v, op);
              if (isScoped) return { where: mine(wrapped ? v['where'] : {}), data: payload };
              return wrapped ? { ...v, ...(v['where'] ? { where: mine(v['where']) } : {}), data: payload } : payload;
            });
            break;
          case 'delete':
          case 'deleteMany':
          case 'disconnect':
            // `true` (to-one) becomes a filter: only when the linked row is the tenant's own
            if (value !== false && (isScoped || value !== true)) next[kind] = await each(value, async (w: unknown) => mine(w === true ? {} : w));
            break;
          default:
            break;
        }
      }
      data[rel.name] = next;
    }
  }

  // ── reads through relations ──────────────────────────────────────────────

  /**
   * Relation filters (`badge.findMany({ where: { user: { … } } })`) only look at the tenant's own rows,
   * so the answer says nothing about other tenants.
   */
  function secureWhere(model: string, where: unknown, op: Op): any {
    if (!where || typeof where !== 'object') return where;
    if (Array.isArray(where)) return where.map((w) => secureWhere(model, w, op));
    const out: AnyRecord = { ...(where as AnyRecord) };
    for (const [key, value] of Object.entries(out)) {
      if (key === 'AND' || key === 'OR' || key === 'NOT') {
        out[key] = secureWhere(model, value, op);
        continue;
      }
      const rel = relationsOf(model).get(key);
      if (!rel || !value || typeof value !== 'object') continue;
      const limit = scoped.has(rel.type);
      const inner = (w: unknown) => {
        const safe = secureWhere(rel.type, w, op);
        return limit && safe && typeof safe === 'object' ? own(safe, op) : safe;
      };
      const next: AnyRecord = {};
      if (rel.isList || 'is' in value || 'isNot' in value) {
        for (const [how, w] of Object.entries(value as AnyRecord)) {
          next[how] = how === 'every' && limit ? { OR: [{ NOT: own({}, op) }, secureWhere(rel.type, w, op)] } : inner(w);
        }
        out[key] = next;
      } else out[key] = inner(value);
    }
    return out;
  }

  /** Sorting a global table by its tenant rows would show their order, or their number, for all tenants. */
  function guardOrder(model: string, orderBy: unknown): void {
    for (const entry of Array.isArray(orderBy) ? orderBy : [orderBy]) {
      if (!entry || typeof entry !== 'object') continue;
      for (const [key, value] of Object.entries(entry as AnyRecord)) {
        const rel = relationsOf(model).get(key);
        if (!rel || !value) continue;
        if (scoped.has(rel.type) && !scoped.has(model)) throw refuse(`to sort ${model} by ${key}: it would use the rows of every tenant.`);
        guardOrder(rel.type, value);
      }
    }
  }
  /** `orderBy` and `cursor` of one query. A cursor of another tenant's row must behave like one that does not exist. */
  function securePaging(model: string, args: AnyRecord, op: Op) {
    if (args['orderBy']) guardOrder(model, args['orderBy']);
    if (args['cursor'] && scoped.has(model)) args['cursor'] = own(args['cursor'], op);
  }

  /** What to do with one relation of the result. */
  type Step = { name: string; check: boolean; strip: boolean; steps: Step[] };

  /** Limit `select` / `include` to the current tenant's rows, at every level. */
  function secureRead(model: string, args: AnyRecord, op: Op): { args: AnyRecord; steps: Step[] } {
    const out: AnyRecord = { ...args };
    const steps: Step[] = [];
    for (const key of ['select', 'include']) {
      if (!out[key] || typeof out[key] !== 'object') continue;
      const next: AnyRecord = { ...out[key] };
      for (const [name, value] of Object.entries(next)) {
        if (!value) continue;
        if (name === '_count') {
          next[name] = secureCount(model, value, op);
          continue;
        }
        const rel = relationsOf(model).get(name);
        if (!rel) continue;
        const inner = secureRead(rel.type, value === true ? {} : value, op);
        const a = inner.args;
        if (a['where']) a['where'] = secureWhere(rel.type, a['where'], op);
        securePaging(rel.type, a, op);
        let strip = false;
        const check = scoped.has(rel.type) && !rel.isList;
        if (scoped.has(rel.type) && rel.isList) a['where'] = own(a['where'], op);
        if (check) {
          op.tenantId(); // throws without a tenant
          // Prisma cannot filter a required to-one relation, so read its tenant and check the result.
          if (a['select']) {
            strip = !a['select'][field];
            a['select'] = { ...a['select'], [field]: true };
          } else if (a['omit']?.[field] || (a['omit']?.[field] === undefined && base['_globalOmit']?.[lowerFirst(rel.type)]?.[field])) {
            strip = true;
            a['omit'] = { ...a['omit'], [field]: false };
          }
        }
        next[name] = Object.keys(a).length ? a : true;
        if (check || inner.steps.length) steps.push({ name, check, strip, steps: inner.steps });
      }
      out[key] = next;
    }
    return { args: out, steps };
  }
  function secureCount(model: string, count: any, op: Op): any {
    const lists = [...relationsOf(model).values()].filter((r) => r.isList);
    if (!lists.some((r) => scoped.has(r.type))) return count;
    const select: AnyRecord = count === true ? Object.fromEntries(lists.map((r) => [r.name, true])) : { ...count.select };
    for (const r of lists) {
      const value = select[r.name];
      if (!value) continue;
      const where = value === true ? undefined : secureWhere(r.type, value.where, op);
      if (scoped.has(r.type)) select[r.name] = { where: own(where, op) };
      else if (where) select[r.name] = { where };
    }
    return { select };
  }
  /** Another tenant's row behind a to-one relation is returned as `null`. */
  function cleanResult(result: any, steps: Step[], op: Op): any {
    if (!result || typeof result !== 'object' || !steps.length) return result;
    if (Array.isArray(result)) {
      for (const row of result) cleanResult(row, steps, op);
      return result;
    }
    for (const step of steps) {
      const row = result[step.name];
      if (!row) continue;
      if (step.check && String(row[field]) !== op.tenantId()) {
        result[step.name] = null;
        continue;
      }
      cleanResult(row, step.steps, op);
      // Not deleted: a computed field of another extension may need it.
      if (step.strip) Object.defineProperty(row, field, { value: row[field], enumerable: false, configurable: true, writable: true });
    }
    return result;
  }

  /**
   * The fluent API (`badge.findUnique(…).user()`) returns the relation itself, not the badge around it.
   * `dataPath` says where the result comes from: `['select', 'user']`.
   */
  function cleanAt(result: any, steps: Step[], dataPath: string[] | undefined, op: Op): any {
    const names = (dataPath ?? []).filter((_, i) => i % 2 === 1);
    if (!names.length) return cleanResult(result, steps, op);
    let level = steps;
    for (const name of names.slice(0, -1)) level = level.find((s) => s.name === name)?.steps ?? [];
    const last = names[names.length - 1]!;
    const box: AnyRecord = { [last]: result };
    cleanResult(box, level.filter((s) => s.name === last), op);
    return box[last];
  }

  /**
   * `badge.findUnique(…).user().country()` returns only the country. Look up the rows on the way:
   * true when one of them belongs to another tenant.
   */
  async function passesForeignRow(model: string, operation: string, a: AnyRecord, steps: Step[], dataPath: string[] | undefined, op: Op) {
    const names = (dataPath ?? []).filter((_, i) => i % 2 === 1).slice(0, -1);
    const way: Step[] = [];
    let level = steps;
    for (const name of names) {
      const step = level.find((s) => s.name === name);
      if (!step) break;
      way.push(step);
      level = step.steps;
    }
    if (!way.some((s) => s.check)) return false;
    if (!operation.startsWith('find')) throw refuse(`to follow relations after ${model}.${operation}(). Use select instead.`);
    let select: AnyRecord = {};
    for (const step of [...way].reverse()) select = { [step.name]: { select: { ...select, ...(step.check ? { [field]: true } : {}) } } };
    const { include: _i, omit: _o, ...rest } = a;
    let row = await table(model, op)[operation]({ ...rest, select });
    for (const step of way) {
      row = row?.[step.name];
      if (!row || (step.check && !isMine(row, op))) return true;
    }
    return false;
  }

  /** Inside `$transaction(async (tx) => …)` the checks must see the rows that the transaction wrote. */
  function checkClient(internal: AnyRecord | undefined): AnyRecord {
    const tx = internal?.['transaction'];
    return tx?.kind === 'itx' && typeof base['_createItxClient'] === 'function' ? base['_createItxClient'](tx) : base;
  }

  // ── the extension ───────────────────────────────────────────────────────

  const extended = base['$extends']({
    name: 'node-tenant-tenantId',
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query, __internalParams }: AnyRecord) {
          const isScoped = scoped.has(model);
          if (!isScoped && !relationsOf(model).size) return query(args); // a global table on its own
          const what = `${model}.${operation}()`;
          const op: Op = { tenantId: () => tenantIdOrThrow(what), client: checkClient(__internalParams), refs: new Map() };
          if (isScoped) op.tenantId(); // fail closed, before anything else
          if (isScoped && (operation === 'findRaw' || operation === 'aggregateRaw')) {
            throw refuse(`${what}: raw queries are not filtered. Use the plain client, and add ${field} yourself.`);
          }

          let a: AnyRecord = { ...(args ?? {}) };
          if (a['where']) a['where'] = secureWhere(model, a['where'], op);
          if (isScoped && WHERE_OPS.has(operation)) a['where'] = own(a['where'], op);

          securePaging(model, a, op);
          const parent = a['where'] ? { where: a['where'] } : undefined;

          switch (operation) {
            case 'create':
              a['data'] = await prepareCreate(model, a['data'], op);
              break;
            case 'createMany':
            case 'createManyAndReturn':
              a['data'] = await each(a['data'], (d: AnyRecord) => prepareCreate(model, d, op));
              break;
            case 'update':
            case 'updateMany':
            case 'updateManyAndReturn':
              a['data'] = await prepareUpdate(model, a['data'], op, parent ?? { where: {} });
              break;
            case 'upsert':
              a['create'] = await prepareCreate(model, a['create'], op);
              a['update'] = await prepareUpdate(model, a['update'], op, parent);
              break;
            default:
              break;
          }
          await checkForeignKeys(op);
          if (operation === 'count' || operation === 'aggregate' || operation === 'groupBy') return query(a);
          const read = secureRead(model, a, op);
          a = read.args;
          const path = __internalParams?.['dataPath'];
          if (path?.length > 2 && (await passesForeignRow(model, operation, a, read.steps, path, op))) return null;
          return cleanAt(await query(a), read.steps, path, op);
        },
      },
    },
  });

  if (options.deleteWithTenant ?? true) {
    const order = deleteOrder(models, scoped);
    registerTenantDataCleaner(async () => {
      // `order` is right when the data model has foreign-key info (Prisma 5/6). Prisma 7 drops it,
      // so a parent can come before its child: that deleteMany fails with a foreign-key error and
      // deletes nothing (one statement). Retry it after the others, until a pass makes no progress.
      let total = 0;
      let pending = order;
      while (pending.length) {
        const failed: string[] = [];
        let lastError: unknown;
        for (const model of pending) {
          try {
            const res = await extended[lowerFirst(model)].deleteMany({});
            total += res?.count ?? 0;
          } catch (err) {
            if (!isForeignKeyError(err)) throw err;
            failed.push(model);
            lastError = err;
          }
        }
        if (failed.length === pending.length) throw lastError;
        pending = failed;
      }
      return total;
    });
  }

  return extended as T;
}

/** Prisma's "foreign key constraint failed" error (code P2003). */
function isForeignKeyError(err: unknown): boolean {
  return (err as AnyRecord | null)?.['code'] === 'P2003';
}

/**
 * Child tables (holding the foreign key) before their parents, so deletes don't hit FK errors.
 * Needs `relationFromFields` (Prisma 5/6). Without it (Prisma 7) the order is a guess and the
 * cleaner's retry loop fixes it.
 */
function deleteOrder(models: Record<string, ModelMeta>, scoped: Set<string>): string[] {
  const refs = new Map<string, Set<string>>(); // child -> parents it points to
  for (const name of scoped) {
    const parents = new Set<string>();
    for (const f of models[name]!.fields) {
      if (f.kind === 'object' && (f.relationFromFields?.length ?? 0) > 0 && f.type !== name && scoped.has(f.type)) {
        parents.add(f.type);
      }
    }
    refs.set(name, parents);
  }
  const order: string[] = [];
  const remaining = new Set(scoped);
  while (remaining.size) {
    // a model can go next when no remaining model still points to it
    const next = [...remaining].find((m) => ![...remaining].some((o) => o !== m && refs.get(o)!.has(m)));
    const pick = next ?? [...remaining][0]!; // cycle: best effort
    order.push(pick);
    remaining.delete(pick);
  }
  return order;
}
