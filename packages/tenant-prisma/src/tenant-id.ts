import { TenantContextManager, registerTenantDataCleaner } from '@node-tenant/tenant-core';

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
type FieldMeta = { name: string; kind: string; type: string; relationFromFields?: string[] };
type ModelMeta = { fields: FieldMeta[] };

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

const WHERE_OPS = new Set([
  'findMany', 'findFirst', 'findFirstOrThrow', 'findUnique', 'findUniqueOrThrow',
  'count', 'aggregate', 'groupBy', 'update', 'updateMany', 'delete', 'deleteMany', 'upsert',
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
  const relationsOf = (model: string) =>
    new Map((models[model]?.fields ?? []).filter((f) => f.kind === 'object').map((f) => [f.name, f.type]));

  // ── guards ──────────────────────────────────────────────────────────────
  const refuse = (msg: string) => new Error(`[tenant-prisma] Refusing ${msg}`);

  function guardScalar(value: unknown, tenantId: string, where: string) {
    if (value === undefined) return;
    const v = value && typeof value === 'object' && 'set' in (value as AnyRecord) ? (value as AnyRecord)['set'] : value;
    if (String(v) !== tenantId) throw refuse(`to write ${field}=${String(v)} in ${where} while the current tenant is ${tenantId}.`);
  }

  async function assertOwned(model: string, where: AnyRecord, tenantId: string, how: string) {
    const delegate = base[lowerFirst(model)];
    const mine = await delegate.findUnique({ where: { ...where, [field]: tenantId } });
    if (!mine) throw refuse(`to ${how} a ${model} that belongs to another tenant (or does not exist).`);
  }

  /** Stamp a create payload (and its nested writes) for `model`. */
  async function prepareCreate(model: string, data: AnyRecord, tenantId: string): Promise<AnyRecord> {
    if (!data || typeof data !== 'object') return data;
    const out: AnyRecord = { ...data };
    if (scoped.has(model)) {
      guardScalar(out[field], tenantId, `${model} create`);
      out[field] = tenantId;
    }
    await prepareNested(model, out, tenantId);
    return out;
  }

  /** Guard an update payload (and its nested writes) for `model`. */
  async function prepareUpdate(model: string, data: AnyRecord, tenantId: string): Promise<AnyRecord> {
    if (!data || typeof data !== 'object') return data;
    const out: AnyRecord = { ...data };
    if (scoped.has(model)) guardScalar(out[field], tenantId, `${model} update`);
    await prepareNested(model, out, tenantId);
    return out;
  }

  const each = async <V>(value: V | V[], fn: (v: V) => Promise<V>) =>
    Array.isArray(value) ? Promise.all(value.map(fn)) : fn(value);

  /** Walk relation fields of a create/update payload. */
  async function prepareNested(model: string, data: AnyRecord, tenantId: string) {
    for (const [rel, target] of relationsOf(model)) {
      const ops = data[rel] as AnyRecord | undefined;
      if (!ops || typeof ops !== 'object') continue;
      const next: AnyRecord = { ...ops };
      for (const [op, value] of Object.entries(ops)) {
        switch (op) {
          case 'create':
            next[op] = await each(value, (v: AnyRecord) => prepareCreate(target, v, tenantId));
            break;
          case 'createMany':
            next[op] = { ...value, data: await each(value.data, (v: AnyRecord) => prepareCreate(target, v, tenantId)) };
            break;
          case 'connect':
          case 'set':
            if (scoped.has(target)) await each(value, async (w: AnyRecord) => { await assertOwned(target, w, tenantId, op); return w; });
            break;
          case 'connectOrCreate':
            next[op] = await each(value, async (v: AnyRecord) => {
              if (scoped.has(target)) {
                const delegate = base[lowerFirst(target)];
                const anywhere = await delegate.findUnique({ where: v['where'] });
                if (anywhere && String(anywhere[field]) !== tenantId) {
                  throw refuse(`to connect a ${target} that belongs to another tenant (or does not exist).`);
                }
              }
              return { ...v, create: await prepareCreate(target, v['create'], tenantId) };
            });
            break;
          case 'upsert':
            next[op] = await each(value, async (v: AnyRecord) => ({
              ...v,
              create: await prepareCreate(target, v['create'], tenantId),
              update: await prepareUpdate(target, v['update'], tenantId),
            }));
            break;
          case 'update':
          case 'updateMany':
            next[op] = await each(value, async (v: AnyRecord) =>
              v && 'data' in v ? { ...v, data: await prepareUpdate(target, v['data'], tenantId) } : prepareUpdate(target, v, tenantId),
            );
            break;
          default:
            // disconnect, delete, deleteMany: only reach rows already linked to this tenant's parent
            break;
        }
      }
      data[rel] = next;
    }
  }

  // ── the extension ───────────────────────────────────────────────────────
  const extended = base['$extends']({
    name: 'node-tenant-tenantId',
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }: AnyRecord) {
          if (!scoped.has(model)) return query(args);
          const tenantId = tenantIdOrThrow(`${model}.${operation}()`);
          const a: AnyRecord = { ...(args ?? {}) };

          if (WHERE_OPS.has(operation)) a['where'] = { ...(a['where'] ?? {}), [field]: tenantId }; // tenant always wins

          switch (operation) {
            case 'create':
              a['data'] = await prepareCreate(model, a['data'], tenantId);
              break;
            case 'createMany':
            case 'createManyAndReturn':
              a['data'] = await each(a['data'], (d: AnyRecord) => prepareCreate(model, d, tenantId));
              break;
            case 'update':
            case 'updateMany':
              a['data'] = await prepareUpdate(model, a['data'], tenantId);
              break;
            case 'upsert':
              a['create'] = await prepareCreate(model, a['create'], tenantId);
              a['update'] = await prepareUpdate(model, a['update'], tenantId);
              break;
            default:
              break;
          }
          return query(a);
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
