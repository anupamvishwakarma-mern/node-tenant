import mongoose from 'mongoose';
import type { Schema } from 'mongoose';
import { TenantContextManager, registerTenantDataCleaner } from '@node-tenant/tenant-core';
import { assertMongooseVersion } from './version.js';

// ─────────────────────────────────────────────────────────────────────────────
// Strategy: 'tenantId' — one shared database, every document has a tenantId
// ─────────────────────────────────────────────────────────────────────────────

export interface TenantIdPluginOptions {
  /** Field that stores the tenant id. Default: `'tenantId'`. */
  field?: string;
  /**
   * When `true` (default) any query/save outside a tenant context throws,
   * so you can never accidentally read or write without a tenant.
   * Set to `false` for models that admin scripts must query across all tenants.
   */
  strict?: boolean;
  /** Add an index on the tenant field. Default: `true`. */
  index?: boolean;
  /**
   * Delete this model's documents when `tenant.deleteTenant(id, { deleteData: true })` runs.
   * Default: `true`. Set `false` for data you must keep (e.g. invoices for accounting).
   */
  deleteWithTenant?: boolean;
}

// ─── deleteTenant({ deleteData: true }) support ──────────────────────────────

type CleanupModel = {
  deleteMany(filter: object): PromiseLike<{ deletedCount?: number }>;
  modelName?: string;
  /** The model's connection. `_closeCalled` is set by close() and cleared when it opens again. */
  db?: { _closeCalled?: boolean; _nodeTenantPool?: boolean; models?: Record<string, unknown> };
};
const cleanupModels = new Set<CleanupModel>();
let cleanerRegistered = false;

/** Models whose data is deleted with their tenant (for debugging / tests). */
export function getTenantIdPluginModels(): ReadonlyArray<CleanupModel> {
  return [...cleanupModels];
}

function trackForCleanup(schema: Schema): void {
  // Mongoose emits 'init' on the schema for every model compiled from it (v8 and v9).
  schema.on('init', (model: CleanupModel) => {
    cleanupModels.add(model);
  });
  if (!cleanerRegistered) {
    cleanerRegistered = true;
    // Runs inside the deleted tenant's context, so deleteMany({}) is scoped by this plugin.
    registerTenantDataCleaner(async () => {
      let total = 0;
      // A closed connection can't delete anything. Fail BEFORE deleting, so the tenant stays and can be retried.
      for (const model of cleanupModels) {
        if (!model.db?._closeCalled) continue;
        // Closed by the pool, or the model was removed with deleteModel(): nothing left to do with it.
        if (model.db._nodeTenantPool || (model.modelName && model.db.models && !(model.modelName in model.db.models))) {
          cleanupModels.delete(model);
          continue;
        }
        throw new Error(
          `[tenant-mongoose] deleteData: the connection of model "${model.modelName}" is closed, so its documents ` +
            "can't be deleted. Open it again, or remove the model with connection.deleteModel(name), then retry.",
        );
      }
      for (const model of cleanupModels) {
        const res = await model.deleteMany({});
        total += res?.deletedCount ?? 0;
      }
      return total;
    });
  }
}

const QUERY_OPS = [
  'countDocuments',
  'deleteMany',
  'deleteOne',
  'distinct',
  'find',
  'findOne',
  'findOneAndDelete',
  'findOneAndReplace',
  'findOneAndUpdate',
  'replaceOne',
  'updateMany',
  'updateOne',
] as const;

const REPLACE_OPS = new Set(['replaceOne', 'findOneAndReplace']);

type AnyRecord = Record<string, unknown>;

function tenantIdOrThrow(strict: boolean, action: string): string | undefined {
  const ctx = TenantContextManager.current();
  if (ctx) return ctx.id;
  if (strict) {
    throw new Error(
      `[tenant-mongoose] ${action} ran without a tenant context. ` +
        'Run it inside tenantMiddleware() or tenancy.runAsTenant(), ' +
        'or use tenantIdPlugin with { strict: false } for admin-only models.',
    );
  }
  return undefined;
}

function crossTenantError(field: string, value: unknown, tenantId: string): Error {
  return new Error(
    `[tenant-mongoose] Refusing to write ${field}=${String(value)} while the current tenant is ${tenantId}.`,
  );
}

/**
 * Limit a filter to the current tenant. A filter that asks for another tenant throws: replacing the value
 * would run the query, for example a delete, on the current tenant's documents.
 */
function ownFilter(filter: unknown, field: string, tenantId: string): AnyRecord {
  const f = (filter as AnyRecord | undefined) ?? {};
  const given = f[field];
  if (given !== undefined) {
    const ops = Object.entries(Object.getPrototypeOf(given ?? 0) === Object.prototype ? (given as AnyRecord) : { $eq: given });
    const [op, v] = ops[0] ?? [];
    const ids = op === '$in' && Array.isArray(v) ? v : [v]; // populate() writes { $in: [id] }
    const known = ops.length === 1 && (op === '$eq' || op === '$in');
    if (!known || !ids.length || ids.some((id) => String(id) !== tenantId)) {
      throw new Error(
        `[tenant-mongoose] Refusing a filter on another ${field} while the current tenant is ${tenantId}. ` +
          `Remove ${field} from the filter, or use runAsTenant() for the other tenant.`,
      );
    }
  }
  return { ...f, [field]: tenantId };
}

/**
 * Throw if an update document would move a record to another tenant or remove its tenant field.
 * Handles classic updates (`{ $set: … }`), plain replacement-style objects and update pipelines (arrays).
 */
function guardUpdate(update: unknown, field: string, tenantId: string): void {
  if (!update || typeof update !== 'object') return;
  if (Array.isArray(update)) {
    // Aggregation-pipeline update: refuse any stage that mentions the tenant field (fail closed).
    const text = JSON.stringify(update);
    if (text.includes(`"${field}"`) || text.includes(`"${field}.`)) {
      throw new Error(`[tenant-mongoose] Refusing an update pipeline that touches ${field}.`);
    }
    // These replace the whole document, so the new tenant id can come from inside another field.
    for (const stage of update as AnyRecord[]) {
      for (const op of ['$replaceRoot', '$replaceWith']) {
        if (stage && op in stage) throw new Error(`[tenant-mongoose] Refusing ${op} in an update pipeline.`);
      }
      // { $project: { name: 1 } } keeps only `name`, so it would remove the tenant field.
      if (Object.entries((stage?.['$project'] as AnyRecord | undefined) ?? {}).some(([k, v]) => k !== '_id' && v !== 0 && v !== false)) {
        throw new Error(`[tenant-mongoose] Refusing $project in an update pipeline: it would remove ${field}. Use $unset.`);
      }
    }
    return;
  }
  const u = update as AnyRecord;
  const $set = u['$set'] as AnyRecord | undefined;
  const $setOnInsert = u['$setOnInsert'] as AnyRecord | undefined;
  const $unset = u['$unset'] as AnyRecord | undefined;
  for (const v of [u[field], $set?.[field], $setOnInsert?.[field]]) {
    if (v !== undefined && String(v) !== tenantId) throw crossTenantError(field, v, tenantId);
  }
  if ($unset && field in $unset) {
    throw new Error(`[tenant-mongoose] Refusing to $unset ${field}.`);
  }
  // { $rename: { other: 'tenantId' } } would copy the value of another field into the tenant field.
  if (Object.values((u['$rename'] as AnyRecord | undefined) ?? {}).some((to) => String(to) === field)) {
    throw new Error(`[tenant-mongoose] Refusing to $rename a field to ${field}.`);
  }
  for (const op of ['$rename', '$inc', '$push', '$pull', '$addToSet', '$currentDate', '$mul', '$min', '$max']) {
    const part = u[op] as AnyRecord | undefined;
    if (part && field in part) throw new Error(`[tenant-mongoose] Refusing to ${op} ${field}.`);
  }
}

/** Stamp the tenant field on a new document, or throw if it belongs to another tenant. */
function stampDocument(doc: AnyRecord, field: string, tenantId: string): void {
  const current = doc[field];
  if (current === undefined || current === null || current === '') doc[field] = tenantId;
  else if (String(current) !== tenantId) throw crossTenantError(field, current, tenantId);
}

/**
 * Mongoose schema plugin for the `tenantId` strategy (shared database).
 *
 * - Adds a `tenantId` field to the schema.
 * - New documents get `tenantId` from the current tenant automatically.
 * - Every find / count / update / delete / aggregate is filtered by `tenantId`.
 * - Writing a different tenant's id, or filtering by it, throws.
 *
 * Usage:
 *   const NoteSchema = new mongoose.Schema({ text: String });
 *   NoteSchema.plugin(tenantIdPlugin);
 *   const Note = mongoose.model('Note', NoteSchema);
 *   await Note.find(); // only the current tenant's notes
 */
export function tenantIdPlugin(schema: Schema, options: TenantIdPluginOptions = {}): void {
  const field = options.field ?? 'tenantId';
  const strict = options.strict ?? true;

  assertMongooseVersion(mongoose?.version);
  if (field.includes('.')) throw new Error(`[tenant-mongoose] field "${field}" must be a top-level field, without a dot.`);
  // translateAliases would rewrite an update on the alias into one on the tenant field, past the guard.
  if ((schema.path(field) as { options?: { alias?: unknown } } | undefined)?.options?.alias) {
    throw new Error(`[tenant-mongoose] The tenant field "${field}" can't have an alias.`);
  }

  if (!schema.path(field)) {
    schema.add({ [field]: { type: String, required: true, index: options.index ?? true } });
  }

  if (options.deleteWithTenant ?? true) trackForCleanup(schema);

  // New documents: fill tenantId. Existing ones: refuse to save another tenant's document.
  function guardDocument(this: AnyRecord & { isNew: boolean; $where?: AnyRecord; isModified(path: string): boolean }) {
    const tenantId = tenantIdOrThrow(strict, 'Saving a document');
    if (!tenantId) return;
    // Mongoose updates by _id only. The field may not be loaded (select('name')), so the database must check it too.
    if (!this.isNew) this.$where = { ...this.$where, [field]: tenantId };
    const current = this[field];
    if (current === undefined || current === null || current === '') {
      if (this.isNew) this[field] = tenantId;
      else if (this.isModified(field)) throw new Error(`[tenant-mongoose] Refusing to remove ${field}.`);
      return;
    }
    if (String(current) !== tenantId) throw crossTenantError(field, current, tenantId);
  }
  // Before validation, so `required` passes. Again before saving, because
  // save({ validateBeforeSave: false }) skips the validate hooks.
  schema.pre('validate', guardDocument);
  schema.pre('save', guardDocument);

  // Queries: always add { tenantId } to the filter.
  for (const op of QUERY_OPS) {
    schema.pre(op as 'find', function (this: any) {
      const tenantId = tenantIdOrThrow(strict, `${op}()`);
      if (!tenantId) return;
      ownFilter(this.getFilter(), field, tenantId);

      const update = typeof this.getUpdate === 'function' ? (this.getUpdate() as AnyRecord | null) : null;
      if (update) {
        guardUpdate(update, field, tenantId);
        if (REPLACE_OPS.has(op)) this.setUpdate({ ...update, [field]: tenantId });
      }

      this.where({ [field]: tenantId });
    });
  }

  // estimatedDocumentCount() cannot be filtered — it would leak the total of all tenants.
  schema.pre('estimatedDocumentCount' as 'find', function () {
    if (TenantContextManager.current() || strict) {
      throw new Error(
        '[tenant-mongoose] estimatedDocumentCount() is not tenant-scoped. Use countDocuments() instead.',
      );
    }
  });

  // Aggregations: prepend { $match: { tenantId } }.
  schema.pre('aggregate', function (this: any) {
    const tenantId = tenantIdOrThrow(strict, 'aggregate()');
    if (!tenantId) return;
    const pipeline = this.pipeline() as Array<{ $match?: AnyRecord }>;
    const first = pipeline[0]?.$match;
    // $text is only allowed in the very first stage, so the tenant condition joins that stage.
    if (first && '$text' in first) pipeline[0] = { $match: { $and: [first, { [field]: tenantId }] } };
    else this.pipeline().unshift({ $match: { [field]: tenantId } });
  });

  // insertMany: stamp every document.
  // Mongoose 8 calls this hook as (next, docs, options); Mongoose 9 as (docs, options).
  // IMPORTANT: keep 3 declared parameters. Mongoose 8 (Kareem) looks at fn.length —
  // a `(...args)` function has length 0 and would receive NO arguments at all.
  schema.pre('insertMany', function (this: unknown, a0: unknown, a1: unknown, _a2: unknown) {
    const next = typeof a0 === 'function' ? (a0 as (err?: Error) => void) : undefined;
    const docs = next ? a1 : a0;
    try {
      const tenantId = tenantIdOrThrow(strict, 'insertMany()');
      if (tenantId) {
        const list = (Array.isArray(docs) ? docs : [docs]) as AnyRecord[];
        for (const doc of list) {
          if (doc && typeof doc === 'object') stampDocument(doc, field, tenantId);
        }
      }
    } catch (err) {
      if (next) return next(err as Error);
      throw err;
    }
    next?.();
  } as any);

  // bulkWrite: scope every operation (filters, inserts, replacements, upserts).
  // Mongoose 8 calls this hook as (next, ops, options); Mongoose 9 as (ops, options).
  // Keep 3 declared parameters (see insertMany above).
  schema.pre('bulkWrite', function (this: unknown, a0: unknown, a1: unknown, _a2: unknown) {
    const next = typeof a0 === 'function' ? (a0 as (err?: Error) => void) : undefined;
    const ops = (next ? a1 : a0) as AnyRecord[] | undefined;
    try {
      const tenantId = tenantIdOrThrow(strict, 'bulkWrite()');
      if (tenantId && Array.isArray(ops)) {
        for (const entry of ops) {
          for (const [kind, body] of Object.entries(entry ?? {})) {
            const b = body as AnyRecord;
            switch (kind) {
              case 'insertOne':
                if (b['document'] && typeof b['document'] === 'object') {
                  stampDocument(b['document'] as AnyRecord, field, tenantId);
                }
                break;
              case 'updateOne':
              case 'updateMany':
                guardUpdate(b['update'], field, tenantId);
                b['filter'] = ownFilter(b['filter'], field, tenantId);
                break;
              case 'replaceOne': {
                const replacement = (b['replacement'] as AnyRecord) ?? {};
                stampDocument(replacement, field, tenantId);
                b['replacement'] = replacement;
                b['filter'] = ownFilter(b['filter'], field, tenantId);
                break;
              }
              case 'deleteOne':
              case 'deleteMany':
                b['filter'] = ownFilter(b['filter'], field, tenantId);
                break;
              default:
                throw new Error(`[tenant-mongoose] bulkWrite operation "${kind}" is not supported by tenantIdPlugin.`);
            }
          }
        }
      }
    } catch (err) {
      if (next) return next(err as Error);
      throw err;
    }
    next?.();
  } as any);

  // Not scoped: raw Model.collection.* calls and $lookup into other collections — see README.
}
