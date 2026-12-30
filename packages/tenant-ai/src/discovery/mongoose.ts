import { TenantAIError } from '../errors.js';
import type {
  WriteOp,
  AIModelSource,
  CompiledFilter,
  CompiledInclude,
  CompiledQuery,
  DiscoveredEntity,
  DiscoveredField,
  DiscoveredRelation,
  DiscoveryAdapter,
  ExecutionContext,
  ExecutorResult,
  FieldType,
} from '../types.js';

// Minimal structural types: tenant-ai never imports mongoose (it is an optional peer).
interface SchemaTypeLike {
  instance?: string;
  options?: { ref?: unknown; select?: boolean };
  caster?: SchemaTypeLike;
  $isMongooseArray?: boolean;
}
interface SchemaLike {
  eachPath(fn: (path: string, type: SchemaTypeLike) => void): void;
}
interface AggregateLike {
  option(o: Record<string, unknown>): AggregateLike;
  exec(): Promise<Array<Record<string, unknown>>>;
}
interface MongooseModelLike {
  modelName: string;
  schema: SchemaLike;
  collection: { collectionName: string };
  db: { model(name: string): MongooseModelLike; models?: Record<string, MongooseModelLike> };
  base: { Types: { ObjectId: { new (v: string): unknown; isValid(v: unknown): boolean } } };
  aggregate(pipeline: Array<Record<string, unknown>>): AggregateLike;
  insertMany?(docs: Array<Record<string, unknown>>): Promise<Array<{ _id: unknown; get?(path: string): unknown } & Record<string, unknown>>>;
  updateOne?(filter: Record<string, unknown>, update: Record<string, unknown>, options?: Record<string, unknown>): Promise<{ matchedCount?: number }>;
}

interface FieldInfo {
  path: string;
  type: FieldType | null;
  objectId: boolean;
  /** Model named in `ref`, if any (known or not). */
  ref?: string | null;
}
interface RelationInfo {
  localPath: string;
  target: string;
  kind: 'one' | 'many';
}
interface ModelInfo {
  model: MongooseModelLike;
  fields: Map<string, FieldInfo>; // semantic name -> info
  relations: Map<string, RelationInfo>;
  tenantPath: string | null;
}

const TYPE_MAP: Record<string, FieldType> = {
  String: 'string',
  Number: 'number',
  Decimal128: 'number',
  Date: 'date',
  Boolean: 'boolean',
  ObjectId: 'id',
  ObjectID: 'id',
};

function isMongooseModel(m: unknown): m is MongooseModelLike {
  const x = m as Partial<MongooseModelLike> | null;
  return (
    typeof m === 'function' &&
    typeof x?.modelName === 'string' &&
    typeof x.schema?.eachPath === 'function' &&
    typeof x.aggregate === 'function'
  );
}

function refName(ref: unknown): string | null {
  if (typeof ref === 'string') return ref;
  if (typeof ref === 'function' && typeof (ref as { modelName?: unknown }).modelName === 'string') {
    return (ref as unknown as { modelName: string }).modelName;
  }
  return null; // ref functions / dynamic refPath: not followed
}

function inspect(model: MongooseModelLike, known: ReadonlySet<string>): ModelInfo {
  const fields = new Map<string, FieldInfo>();
  const relations = new Map<string, RelationInfo>();
  let tenantPath: string | null = null;
  model.schema.eachPath((path, st) => {
    if (path === 'tenantId') tenantPath = path;
    const name = path === '_id' ? 'id' : path;
    const instance = st.instance ?? '';
    const hiddenByOrm = st.options?.select === false;
    if (instance === 'Array') {
      const caster = st.caster;
      const target = refName(caster?.options?.ref);
      if (caster && (caster.instance === 'ObjectId' || caster.instance === 'ObjectID') && target && known.has(target) && !hiddenByOrm) {
        relations.set(name, { localPath: path, target, kind: 'many' });
      }
      fields.set(name, { path, type: null, objectId: false }); // arrays are not filterable in phase 1
      return;
    }
    const type = TYPE_MAP[instance] ?? null;
    const objectId = instance === 'ObjectId' || instance === 'ObjectID';
    const target = refName(st.options?.ref);
    fields.set(name, { path, type: hiddenByOrm ? null : type, objectId, ref: objectId ? target : null });
    if (hiddenByOrm) (fields.get(name) as FieldInfo & { hiddenByOrm?: boolean }).hiddenByOrm = true;
    if (objectId && target && known.has(target) && !hiddenByOrm) {
      relations.set(name, { localPath: path, target, kind: 'one' });
    }
  });
  return { model, fields, relations, tenantPath };
}

/** Escape a string for use as a literal inside a RegExp (`contains`). */
export function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function toMongo(info: ModelInfo, f: CompiledFilter): Record<string, unknown> {
  const fi = info.fields.get(f.field);
  if (!fi) throw new TenantAIError('INVALID_PLAN', `Unknown field '${f.field}'.`);
  const ObjectId = info.model.base.Types.ObjectId;
  const cast = (v: unknown): unknown => {
    if (!fi.objectId || v === null) return v;
    if (typeof v !== 'string' || !/^[a-f0-9]{24}$/i.test(v)) {
      throw new TenantAIError('INVALID_PLAN', `Value for '${f.field}' must be a 24-character id.`);
    }
    return new ObjectId(v);
  };
  // Every condition uses an explicit operator: a value can never become an operator.
  switch (f.op) {
    case 'eq':
      return { [fi.path]: { $eq: cast(f.value) } };
    case 'ne':
      return { [fi.path]: { $ne: cast(f.value) } };
    case 'gt':
    case 'gte':
    case 'lt':
    case 'lte':
      return { [fi.path]: { [`$${f.op}`]: cast(f.value) } };
    case 'in':
      return { [fi.path]: { $in: (f.value as unknown[]).map(cast) } };
    case 'contains':
      return { [fi.path]: { $regex: escapeRegExp(String(f.value)), $options: 'i' } };
  }
}

function getPath(doc: Record<string, unknown>, path: string): unknown {
  let cur: unknown = doc;
  for (const part of path.split('.')) {
    if (cur === null || typeof cur !== 'object') return undefined;
    cur = (cur as Record<string, unknown>)[part];
  }
  return cur;
}

/** AND the app's fixed filter for this model (soft delete, …) onto a filter. */
function withRowFilter(model: string, ctx: ExecutionContext, filter: Record<string, unknown>): Record<string, unknown> {
  const fixed = ctx.rowFilter?.(model);
  return fixed ? { $and: [filter, fixed] } : filter;
}

/** Schema validation failures name the fields, never the values. */
function asInvalidValue(err: unknown): unknown {
  const e = err as { name?: string; errors?: Record<string, unknown>; path?: string };
  if (e?.name !== 'ValidationError' && e?.name !== 'CastError') return err;
  const paths = Object.keys(e.errors ?? {}).join(', ') || e.path || 'a field';
  return new TenantAIError('INVALID_PLAN', `The model's validation refused the value of: ${paths}.`);
}

/** One instance per createTenantAI() call: caches inspections by model name. */
export function createMongooseDiscovery(): DiscoveryAdapter {
  const infos = new Map<string, ModelInfo>();

  const infoFor = (model: MongooseModelLike, known: ReadonlySet<string>): ModelInfo => {
    let info = infos.get(model.modelName);
    if (!info) infos.set(model.modelName, (info = inspect(model, known)));
    return info;
  };

  const targetInfo = (from: ModelInfo, name: string, known: ReadonlySet<string>): ModelInfo => {
    const cached = infos.get(name);
    if (cached) return cached;
    return infoFor(from.model.db.model(name), known);
  };

  return {
    name: 'mongoose',
    matches: isMongooseModel,
    nameOf: (m) => (m as MongooseModelLike).modelName,
    discover(m, known): AIModelSource {
      const model = m as MongooseModelLike;
      const info = infoFor(model, known);
      const entity: DiscoveredEntity = {
        name: model.modelName,
        fields: [...info.fields].map(([name, f]): DiscoveredField => {
          const ref = f.ref;
          return {
            name,
            type: f.type,
            hiddenByOrm: (f as FieldInfo & { hiddenByOrm?: boolean }).hiddenByOrm === true,
            ...(ref ? { referencesModel: ref } : {}),
          };
        }),
        relations: [...info.relations].map(
          ([name, r]): DiscoveredRelation => ({ name, target: r.target, kind: r.kind, ...(r.kind === 'one' ? { foreignKey: name } : {}) }),
        ),
        tenantField: info.tenantPath,
      };

      const scopeFor = (target: ModelInfo, ctx: ExecutionContext, filter: Record<string, unknown>) => {
        const tf = target.tenantPath;
        if (!tf) throw new TenantAIError('CONFIG', `Model '${target.model.modelName}' has no tenantId field.`);
        // Use the database adapter's scope() when it speaks MongoDB; otherwise add the field ourselves.
        const scoped = ctx.adapterName === 'mongodb' && ctx.scope && tf === 'tenantId' ? ctx.scope(filter, ctx.tenantId) : { ...filter, [tf]: ctx.tenantId };
        if (scoped[tf] !== ctx.tenantId) {
          throw new TenantAIError('INTEGRITY_ERROR', 'Tenant scope could not be applied. Query refused.');
        }
        return scoped;
      };

      const projection = (target: ModelInfo, select: string[], include: CompiledInclude[]) => {
        const p: Record<string, 0 | 1 | string> = { _id: 1 };
        if (target.tenantPath) p[target.tenantPath] = 1;
        for (const name of select) {
          const fi = target.fields.get(name);
          if (fi) p[fi.path] = 1;
        }
        for (const inc of include) p[`__inc_${inc.relation}`] = 1;
        return p;
      };

      const lookups = (from: ModelInfo, include: CompiledInclude[], ctx: ExecutionContext): Array<Record<string, unknown>> => {
        const stages: Array<Record<string, unknown>> = [];
        for (const inc of include) {
          const rel = from.relations.get(inc.relation);
          if (!rel) throw new TenantAIError('INVALID_PLAN', `Unknown relation '${inc.relation}'.`);
          const target = targetInfo(from, rel.target, known);
          const as = `__inc_${inc.relation}`;
          const join = rel.kind === 'one' ? { $eq: ['$_id', '$$fk'] } : { $in: ['$_id', { $ifNull: ['$$fk', []] }] };
          stages.push({
            $lookup: {
              from: target.model.collection.collectionName,
              let: { fk: `$${rel.localPath}` },
              pipeline: [
                // The tenant filter is INSIDE the join, before any row is returned.
                { $match: withRowFilter(rel.target, ctx, { $and: [{ $expr: join }, scopeFor(target, ctx, {})] }) },
                { $limit: ctx.maxRows },
                ...lookups(target, inc.children, ctx),
                { $project: projection(target, inc.select, inc.children) },
              ],
              as,
            },
          });
          if (rel.kind === 'one') stages.push({ $addFields: { [as]: { $arrayElemAt: [`$${as}`, 0] } } });
        }
        return stages;
      };

      const mapRow = (target: ModelInfo, doc: Record<string, unknown>, select: string[], include: CompiledInclude[], ctx: ExecutionContext) => {
        // Defense in depth: every returned document must belong to the current tenant.
        if (target.tenantPath && doc[target.tenantPath] !== ctx.tenantId) {
          throw new TenantAIError('INTEGRITY_ERROR', 'A row from another tenant was returned. Query refused.');
        }
        const row: Record<string, unknown> = {};
        for (const name of select) {
          const fi = target.fields.get(name);
          if (fi) row[name] = getPath(doc, fi.path);
        }
        for (const inc of include) {
          const rel = target.relations.get(inc.relation)!;
          const t = targetInfo(target, rel.target, known);
          const v = doc[`__inc_${inc.relation}`];
          row[inc.relation] =
            inc.kind === 'many'
              ? (Array.isArray(v) ? v : []).map((x) => mapRow(t, x as Record<string, unknown>, inc.select, inc.children, ctx))
              : v && typeof v === 'object'
                ? mapRow(t, v as Record<string, unknown>, inc.select, inc.children, ctx)
                : null;
        }
        return row;
      };

      const run = async (pipeline: Array<Record<string, unknown>>, ctx: ExecutionContext) => {
        try {
          return await model.aggregate(pipeline).option({ maxTimeMS: ctx.timeoutMs }).exec();
        } catch (err) {
          const e = err as { code?: number; codeName?: string };
          if (e.code === 50 || e.codeName === 'MaxTimeMSExpired') throw new TenantAIError('TIMEOUT', `Query took longer than ${ctx.timeoutMs} ms.`);
          throw err;
        }
      };

      return {
        entity,
        supportsRowFilters: true,
        async write(op: WriteOp, ctx: ExecutionContext): Promise<{ id: string }> {
          if (!model.insertMany || !model.updateOne) throw new TenantAIError('CONFIG', 'This Mongoose model cannot write.');
          const tf = info.tenantPath;
          if (!tf) throw new TenantAIError('CONFIG', `Model '${model.modelName}' has no tenantId field.`);
          const set: Record<string, unknown> = {};
          for (const [k, v] of Object.entries(op.values)) {
            const f = info.fields.get(k);
            if (!f || f.path === tf || f.path === '_id') throw new TenantAIError('INTEGRITY_ERROR', 'Refused to write the id or tenant field.');
            set[f.path] = v;
          }
          if (op.kind === 'create') {
            const [doc] = await model.insertMany([{ ...set, [tf]: ctx.tenantId }]).catch((err: unknown) => {
              throw asInvalidValue(err);
            });
            if (!doc || (doc.get ? doc.get(tf) : doc[tf]) !== ctx.tenantId) throw new TenantAIError('INTEGRITY_ERROR', 'The new document does not belong to this tenant.');
            return { id: String(doc._id) };
          }
          if (!model.base.Types.ObjectId.isValid(op.id)) throw new TenantAIError('NOT_FOUND', 'No such record in this account.');
          const target = { $and: [{ _id: { $eq: new model.base.Types.ObjectId(op.id) } }, scopeFor(info, ctx, {})] };
          // runValidators: updates skip the schema's min / enum / required rules without it.
          const res = await model.updateOne(withRowFilter(model.modelName, ctx, target), { $set: set }, { runValidators: true }).catch((err: unknown) => {
            throw asInvalidValue(err);
          });
          if (res.matchedCount !== 1) throw new TenantAIError('NOT_FOUND', 'No such record in this account.');
          return { id: op.id };
        },
        async execute(q: CompiledQuery, ctx: ExecutionContext): Promise<ExecutorResult> {
          const conditions = q.filters.map((f) => toMongo(info, f));
          const match = withRowFilter(model.modelName, ctx, scopeFor(info, ctx, conditions.length ? { $and: conditions } : {}));
          const path = (name: string) => info.fields.get(name)!.path;

          if (q.mode === 'count') {
            const out = await run([{ $match: match }, { $count: 'n' }], ctx);
            return { mode: 'count', count: Number(out[0]?.['n'] ?? 0) };
          }
          if (q.mode === 'aggregate') {
            const a = q.aggregate!;
            const out = await run([{ $match: match }, { $group: { _id: null, v: { [`$${a.fn}`]: `$${path(a.field)}` } } }], ctx);
            return { mode: 'aggregate', value: (out[0]?.['v'] as number | null | undefined) ?? null };
          }
          if (q.mode === 'group') {
            const id: Record<string, string> = {};
            q.groupBy.forEach((g, i) => (id[`g${i}`] = `$${path(g)}`));
            const group: Record<string, unknown> = { _id: id, count: { $sum: 1 } };
            if (q.aggregate) group['v'] = { [`$${q.aggregate.fn}`]: `$${path(q.aggregate.field)}` };
            const sort: Record<string, 1 | -1> = {};
            for (const s of q.sort) sort[`_id.g${q.groupBy.indexOf(s.field)}`] = s.direction === 'asc' ? 1 : -1;
            if (!q.sort.length) sort['count'] = -1;
            sort['_id'] = 1;
            const out = await run([{ $match: match }, { $group: group }, { $sort: sort }, { $limit: q.limit }], ctx);
            return {
              mode: 'group',
              groups: out.map((g) => {
                const key: Record<string, unknown> = {};
                q.groupBy.forEach((name, i) => (key[name] = (g['_id'] as Record<string, unknown>)[`g${i}`] ?? null));
                const res: { key: Record<string, unknown>; count: number; value?: number | null } = { key, count: Number(g['count']) };
                if (q.aggregate) res.value = (g['v'] as number | null | undefined) ?? null;
                return res;
              }),
            };
          }
          const sort: Record<string, 1 | -1> = {};
          for (const s of q.sort) sort[path(s.field)] = s.direction === 'asc' ? 1 : -1;
          sort['_id'] = sort['_id'] ?? 1;
          const out = await run(
            [{ $match: match }, { $sort: sort }, { $limit: q.limit }, ...lookups(info, q.include, ctx), { $project: projection(info, q.select, q.include) }],
            ctx,
          );
          return { mode: 'rows', rows: out.map((d) => mapRow(info, d, q.select, q.include, ctx)) };
        },
      };
    },
  };
}
