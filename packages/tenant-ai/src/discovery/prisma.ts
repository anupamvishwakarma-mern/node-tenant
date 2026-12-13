import { TenantAIError } from '../errors.js';
import type {
  WriteOp,
  AIModelSource,
  CompiledFilter,
  CompiledInclude,
  CompiledQuery,
  DiscoveredEntity,
  DiscoveryAdapter,
  ExecutionContext,
  ExecutorResult,
  FieldType,
} from '../types.js';

// Minimal structural types: tenant-ai never imports @prisma/client (optional peer).
interface PrismaFieldMeta {
  name: string;
  kind: 'scalar' | 'object' | 'enum' | 'unsupported';
  type: string;
  isList: boolean;
  isId?: boolean;
  relationFromFields?: string[];
}
interface PrismaClientLike {
  _runtimeDataModel?: { models: Record<string, { fields: PrismaFieldMeta[] }> };
  _activeProvider?: string;
  [delegate: string]: unknown;
}
type Args = Record<string, unknown>;
interface PrismaDelegateLike {
  $name: string;
  $parent: PrismaClientLike;
  findMany(args: Args): Promise<Array<Record<string, unknown>>>;
  count(args: Args): Promise<number>;
  aggregate(args: Args): Promise<Record<string, Record<string, unknown> | null>>;
  groupBy(args: Args): Promise<Array<Record<string, unknown>>>;
  create?(args: Args): Promise<Record<string, unknown>>;
  updateMany?(args: Args): Promise<{ count: number }>;
}

const TYPE_MAP: Record<string, FieldType> = {
  String: 'string',
  Int: 'number',
  Float: 'number',
  Decimal: 'number',
  BigInt: 'number',
  Boolean: 'boolean',
  DateTime: 'date',
};

function isPrismaDelegate(m: unknown): m is PrismaDelegateLike {
  const x = m as Partial<PrismaDelegateLike> | null;
  return (
    !!x &&
    typeof x === 'object' &&
    typeof x.$name === 'string' &&
    !!x.$parent &&
    typeof x.findMany === 'function' &&
    typeof x.groupBy === 'function'
  );
}

function modelsOf(client: PrismaClientLike) {
  const models = client._runtimeDataModel?.models;
  if (!models) {
    throw new TenantAIError('CONFIG', 'Could not read the Prisma data model. Pass delegates of a PrismaClient (Prisma >= 5), e.g. models: [db.user].');
  }
  return models;
}

const TENANT_FIELD = 'tenantId';

/** Prisma discovery: pass model delegates, e.g. `models: [db.user, db.order]`. */
export function createPrismaDiscovery(): DiscoveryAdapter {
  return {
    name: 'prisma',
    matches: isPrismaDelegate,
    nameOf: (m) => (m as PrismaDelegateLike).$name,
    discover(m, known): AIModelSource {
      const delegate = m as PrismaDelegateLike;
      const client = delegate.$parent;
      const all = modelsOf(client);
      const meta = all[delegate.$name];
      if (!meta) throw new TenantAIError('CONFIG', `Prisma model '${delegate.$name}' not found in the data model.`);

      const nativeType = new Map<string, string>(); // field -> Prisma type (BigInt needs a cast)
      const entity: DiscoveredEntity = {
        name: delegate.$name,
        fields: [],
        relations: [],
        tenantField: meta.fields.some((f) => f.kind === 'scalar' && f.name === TENANT_FIELD && f.type === 'String') ? TENANT_FIELD : null,
      };
      for (const f of meta.fields) {
        if (f.kind === 'object') {
          if (known.has(f.type)) {
            const fk = !f.isList && f.relationFromFields?.length === 1 ? f.relationFromFields[0] : undefined;
            entity.relations.push({ name: f.name, target: f.type, kind: f.isList ? 'many' : 'one', ...(fk ? { foreignKey: fk } : {}) });
          }
          continue;
        }
        const type = f.isList ? null : f.kind === 'enum' ? 'string' : f.kind === 'scalar' ? (TYPE_MAP[f.type] ?? null) : null;
        nativeType.set(f.name, f.kind === 'enum' ? 'Enum' : f.type);
        entity.fields.push({ name: f.name, type });
      }

      // Mark foreign-key scalars (even of relations to models the AI can't see) for Phase 6 writes.
      for (const f of meta.fields) {
        if (f.kind !== 'object' || f.isList) continue;
        for (const fk of f.relationFromFields ?? []) {
          const field = entity.fields.find((x) => x.name === fk);
          if (field) field.referencesModel = f.type;
        }
      }

      const provider = client._activeProvider ?? '';
      const insensitive = provider === 'postgresql' || provider === 'mongodb' || provider === 'cockroachdb';

      const relationTarget = (model: string, relation: string) => {
        const field = all[model]?.fields.find((f) => f.name === relation && f.kind === 'object');
        if (!field) throw new TenantAIError('INVALID_PLAN', `Unknown relation '${relation}'.`);
        if (!all[field.type]?.fields.some((f) => f.name === TENANT_FIELD)) {
          throw new TenantAIError('CONFIG', `Model '${field.type}' has no tenantId field.`);
        }
        return field.type;
      };

      const cast = (field: string, v: unknown): unknown => {
        if (v === null) return null;
        if (nativeType.get(field) === 'BigInt' && typeof v === 'number') {
          if (!Number.isInteger(v)) throw new TenantAIError('INVALID_PLAN', `Value for '${field}' must be a whole number.`);
          return BigInt(v);
        }
        return v;
      };

      const toWhere = (f: CompiledFilter): Args => {
        switch (f.op) {
          case 'eq':
            return { [f.field]: f.value === null ? null : { equals: cast(f.field, f.value) } };
          case 'ne':
            return { [f.field]: { not: cast(f.field, f.value) } };
          case 'gt':
          case 'gte':
          case 'lt':
          case 'lte':
            return { [f.field]: { [f.op]: cast(f.field, f.value) } };
          case 'in':
            return { [f.field]: { in: (f.value as unknown[]).map((v) => cast(f.field, v)) } };
          case 'contains':
            return { [f.field]: insensitive ? { contains: f.value, mode: 'insensitive' } : { contains: f.value } };
        }
      };

      const buildSelect = (model: string, select: string[], include: CompiledInclude[], ctx: ExecutionContext): Args => {
        const s: Args = { [TENANT_FIELD]: true };
        for (const name of select) s[name] = true;
        for (const inc of include) {
          const target = relationTarget(model, inc.relation);
          const child = buildSelect(target, inc.select, inc.children, ctx);
          // To-many: tenant filter inside the query. To-one: verified below (Prisma has no where on to-one).
          s[inc.relation] = inc.kind === 'many' ? { select: child, where: { [TENANT_FIELD]: ctx.tenantId }, take: ctx.maxRows } : { select: child };
        }
        return s;
      };

      const verify = (row: Record<string, unknown>, include: CompiledInclude[], ctx: ExecutionContext): void => {
        if (row[TENANT_FIELD] !== ctx.tenantId) {
          throw new TenantAIError('INTEGRITY_ERROR', 'A row from another tenant was returned. Query refused.');
        }
        for (const inc of include) {
          const v = row[inc.relation];
          if (Array.isArray(v)) v.forEach((x) => verify(x as Record<string, unknown>, inc.children, ctx));
          else if (v && typeof v === 'object') verify(v as Record<string, unknown>, inc.children, ctx);
        }
      };

      const idField = meta.fields.find((f) => f.isId)?.name ?? 'id';

      return {
        entity,
        async write(op: WriteOp, ctx: ExecutionContext): Promise<{ id: string }> {
          if (!delegate.create || !delegate.updateMany) throw new TenantAIError('CONFIG', 'This Prisma delegate cannot write.');
          const data: Args = {};
          for (const [k, v] of Object.entries(op.values)) {
            if (k === TENANT_FIELD || k === idField) throw new TenantAIError('INTEGRITY_ERROR', 'Refused to write the id or tenant field.');
            data[k] = cast(k, v);
          }
          if (op.kind === 'create') {
            const row = await delegate.create({ data: { ...data, [TENANT_FIELD]: ctx.tenantId }, select: { [idField]: true, [TENANT_FIELD]: true } });
            if (row[TENANT_FIELD] !== ctx.tenantId) throw new TenantAIError('INTEGRITY_ERROR', 'The new row does not belong to this tenant.');
            return { id: String(row[idField]) };
          }
          // updateMany so the tenant condition is part of the WHERE (update() only takes unique fields).
          const res = await delegate.updateMany({ where: { AND: [{ [idField]: { equals: op.id } }, { [TENANT_FIELD]: ctx.tenantId }] }, data });
          if (res.count !== 1) throw new TenantAIError('NOT_FOUND', 'No such record in this account.');
          return { id: op.id };
        },
        async execute(q: CompiledQuery, ctx: ExecutionContext): Promise<ExecutorResult> {
          // The tenant condition is ALWAYS the last AND item, built from ctx.tenantId only.
          const where: Args = { AND: [...q.filters.map(toWhere), { [TENANT_FIELD]: ctx.tenantId }] };

          if (q.mode === 'count') return { mode: 'count', count: await delegate.count({ where }) };
          if (q.mode === 'aggregate') {
            const a = q.aggregate!;
            const out = await delegate.aggregate({ where, [`_${a.fn}`]: { [a.field]: true } });
            return { mode: 'aggregate', value: (out[`_${a.fn}`]?.[a.field] as number | null | undefined) ?? null };
          }
          if (q.mode === 'group') {
            const args: Args = {
              by: q.groupBy,
              where,
              _count: { _all: true },
              orderBy: q.sort.length ? q.sort.map((s) => ({ [s.field]: s.direction })) : [{ _count: { [q.groupBy[0]!]: 'desc' } }],
              take: q.limit,
            };
            if (q.aggregate) args[`_${q.aggregate.fn}`] = { [q.aggregate.field]: true };
            const out = await delegate.groupBy(args);
            return {
              mode: 'group',
              groups: out.map((g) => {
                const key: Record<string, unknown> = {};
                for (const name of q.groupBy) key[name] = g[name] ?? null;
                const res: { key: Record<string, unknown>; count: number; value?: number | null } = {
                  key,
                  count: Number((g['_count'] as Record<string, unknown>)['_all']),
                };
                if (q.aggregate) res.value = ((g[`_${q.aggregate.fn}`] as Record<string, unknown> | null)?.[q.aggregate.field] as number | null) ?? null;
                return res;
              }),
            };
          }
          const rows = await delegate.findMany({
            where,
            select: buildSelect(delegate.$name, q.select, q.include, ctx),
            ...(q.sort.length ? { orderBy: q.sort.map((s) => ({ [s.field]: s.direction })) } : {}),
            take: q.limit,
          });
          for (const r of rows) verify(r, q.include, ctx);
          return { mode: 'rows', rows };
        },
      };
    },
  };
}
