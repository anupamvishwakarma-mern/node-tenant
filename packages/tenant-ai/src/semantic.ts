import type { Permission } from '@node-tenant/tenant-core';
import { TenantAIError } from './errors.js';
import { isSensitiveFieldName } from './sensitive.js';
import { REDACT_STRATEGIES, type RedactStrategy } from './redact.js';
import type { DiscoveredEntity, SemanticEntity, SemanticField, SemanticRelation } from './types.js';

/** Fields that are NEVER visible, whatever the config says. */
const ALWAYS_HIDDEN = new Set(['tenantId', 'tenant_id', '__v']);

export interface SemanticOptions {
  hide?: string[];
  onlyFields?: Record<string, string[]>;
  unhide?: string[];
  redact?: string[] | Record<string, RedactStrategy>;
  permissions?: Record<string, Permission>;
  rowFilters?: Record<string, Record<string, unknown>>;
}

/**
 * Build the semantic model from discovered entities:
 * - drop models without a tenant field (fail closed),
 * - hide sensitive / unsupported / ORM-hidden / `hide` fields,
 * - drop relations to models that are not listed or are fully hidden,
 * - mark `redact` fields.
 * Unknown names in `hide` / `redact` / `permissions` are a startup error (a typo must not
 * silently leave a field visible).
 */
export function buildSemanticModel(entities: DiscoveredEntity[], options: SemanticOptions): Map<string, SemanticEntity> {
  const byName = new Map(entities.map((e) => [e.name, e]));
  if (byName.size !== entities.length) {
    throw new TenantAIError('CONFIG', 'The same model is listed twice in models: [...].');
  }

  const hiddenModels = new Set<string>();
  const hiddenFields = new Map<string, Set<string>>(); // model -> fields
  const hiddenEverywhere = new Set<string>();
  for (const entry of options.hide ?? []) {
    const dot = entry.indexOf('.');
    if (byName.has(entry)) {
      hiddenModels.add(entry); // hide: ['AuditTrail'] → the whole model
    } else if (dot > 0 && byName.has(entry.slice(0, dot))) {
      const m = entry.slice(0, dot);
      const f = entry.slice(dot + 1); // may be a nested Mongoose path: address.city
      requireField(byName, m, f, 'hide');
      add(hiddenFields, m, f);
    } else if (entities.some((e) => e.fields.some((f) => f.name === entry) || e.relations.some((r) => r.name === entry))) {
      hiddenEverywhere.add(entry); // hide: ['phone'] → in every model
    } else {
      throw new TenantAIError('CONFIG', `hide: '${entry}' is not a model or field name in models: [...].`);
    }
  }

  // redact: ['email'] (mask) or { 'User.email': 'hash', phone: 'mask', 'Customer.*': 'drop' }
  const redactFields = new Map<string, Map<string, RedactStrategy>>(); // model -> field -> strategy
  const redactEverywhere = new Map<string, RedactStrategy>();
  const redactModels = new Map<string, RedactStrategy>();
  const redactEntries: Array<[string, unknown]> = Array.isArray(options.redact)
    ? options.redact.map((e) => [e, 'mask'])
    : Object.entries(options.redact ?? {});
  for (const [entry, strategy] of redactEntries) {
    if (!REDACT_STRATEGIES.includes(strategy as RedactStrategy)) {
      throw new TenantAIError('CONFIG', `redact: '${entry}' has an unknown strategy. Use ${REDACT_STRATEGIES.join(', ')}.`);
    }
    const how = strategy as RedactStrategy;
    const dot = entry.indexOf('.');
    if (dot > 0 && byName.has(entry.slice(0, dot)) && entry.slice(dot + 1) === '*') {
      redactModels.set(entry.slice(0, dot), how);
    } else if (dot > 0 && byName.has(entry.slice(0, dot))) {
      const m = entry.slice(0, dot);
      const f = entry.slice(dot + 1);
      requireField(byName, m, f, 'redact');
      if (!redactFields.has(m)) redactFields.set(m, new Map());
      redactFields.get(m)!.set(f, how);
    } else if (entities.some((e) => e.fields.some((f) => f.name === entry))) {
      redactEverywhere.set(entry, how);
    } else {
      throw new TenantAIError('CONFIG', `redact: '${entry}' is not a field of any model in models: [...].`);
    }
  }

  for (const model of Object.keys(options.permissions ?? {})) {
    if (!byName.has(model)) throw new TenantAIError('CONFIG', `permissions: '${model}' is not in models: [...].`);
  }

  // Allow-list: for a listed model only these fields (and `id`) are visible.
  const allowed = new Map<string, Set<string>>();
  for (const [model, list] of Object.entries(options.onlyFields ?? {})) {
    if (!Array.isArray(list) || list.length === 0) throw new TenantAIError('CONFIG', `onlyFields.${model} must be a non-empty list of fields.`);
    for (const f of list) requireField(byName, model, f, 'onlyFields');
    allowed.set(model, new Set(list));
  }
  // A typo such as `deletdAt: null` matches every row, so soft-deleted rows would show.
  const checkFilter = (model: string, filter: unknown): void => {
    if (!filter || typeof filter !== 'object') return;
    for (const [key, value] of Object.entries(filter)) {
      if (['AND', 'OR', 'NOT', '$and', '$or', '$nor'].includes(key)) {
        for (const part of Array.isArray(value) ? value : [value]) checkFilter(model, part);
        continue;
      }
      const e = byName.get(model)!;
      const known = (name: string) => name === 'id' || name === '_id' || e.fields.some((f) => f.name === name) || e.relations.some((r) => r.name === name);
      if (!known(key) && !known(key.split('.')[0]!)) throw new TenantAIError('CONFIG', `rowFilters: '${model}.${key}' does not exist.`);
    }
  };
  for (const [model, filter] of Object.entries(options.rowFilters ?? {})) {
    if (byName.has(model)) checkFilter(model, filter);
  }
  // Show a field the name check hides (e.g. 'Employee.salary'). Never the tenant field or ORM-hidden fields.
  const unhidden = new Set<string>();
  for (const entry of options.unhide ?? []) {
    const dot = entry.indexOf('.');
    if (dot < 1) throw new TenantAIError('CONFIG', `unhide: write it as 'Model.field' (got '${entry}').`);
    requireField(byName, entry.slice(0, dot), entry.slice(dot + 1), 'unhide');
    unhidden.add(entry);
  }

  const result = new Map<string, SemanticEntity>();
  for (const e of entities) {
    if (hiddenModels.has(e.name)) continue;
    if (!e.tenantField) {
      throw new TenantAIError(
        'CONFIG',
        `Model '${e.name}' has no tenantId field, so its rows can't be scoped to a tenant. ` +
          `Add the tenant field (Mongoose: tenantIdPlugin, Prisma: a tenantId column) or remove it from models: [...].`,
      );
    }
    const fields = new Map<string, SemanticField>();
    const hidden = new Set<string>();
    for (const f of e.fields) {
      const hide =
        f.type === null ||
        f.hiddenByOrm === true ||
        f.name === e.tenantField ||
        ALWAYS_HIDDEN.has(f.name) ||
        (isSensitiveFieldName(f.name) && !unhidden.has(`${e.name}.${f.name}`)) ||
        (allowed.has(e.name) && f.name !== 'id' && !allowed.get(e.name)!.has(f.name)) ||
        hiddenEverywhere.has(f.name) ||
        hiddenFields.get(e.name)?.has(f.name) === true;
      if (hide || f.type === null) {
        hidden.add(f.name);
        continue;
      }
      // Most specific wins: Model.field, then field everywhere, then Model.* (never the id: joins need it).
      const strategy =
        redactFields.get(e.name)?.get(f.name) ?? redactEverywhere.get(f.name) ?? (f.type === 'id' ? undefined : redactModels.get(e.name));
      fields.set(f.name, strategy ? { name: f.name, type: f.type, redacted: true, strategy } : { name: f.name, type: f.type, redacted: false });
    }
    if (fields.size === 0) {
      throw new TenantAIError('CONFIG', `Model '${e.name}' has no visible fields after hiding. Remove it from models: [...].`);
    }
    result.set(e.name, {
      name: e.name,
      fields,
      relations: new Map(), // filled below, once every visible model is known
      tenantField: e.tenantField,
      hiddenFields: hidden,
      requiredPermission: options.permissions?.[e.name] ?? 'read',
    });
  }

  for (const e of entities) {
    const sem = result.get(e.name);
    if (!sem) continue;
    const relations = sem.relations as Map<string, SemanticRelation>;
    for (const r of e.relations) {
      if (!result.has(r.target)) continue; // not listed / hidden → the AI never learns it exists
      if ((isSensitiveFieldName(r.name) && !unhidden.has(`${e.name}.${r.name}`)) || hiddenFields.get(e.name)?.has(r.name) || hiddenEverywhere.has(r.name)) continue;
      // A relation reveals the target's id, which IS the foreign-key value. So if that value is
      // hidden or redacted (by the relation's own name, e.g. a Mongoose ref path, or by its
      // foreign-key field, e.g. Prisma's userId), the relation must not be includable either.
      const concealed = (name: string) =>
        sem.hiddenFields.has(name) ||
        sem.fields.get(name)?.redacted === true ||
        redactFields.get(e.name)?.has(name) === true ||
        redactEverywhere.has(name);
      if (concealed(r.name) || (r.foreignKey !== undefined && concealed(r.foreignKey))) continue;
      relations.set(r.name, { name: r.name, target: r.target, kind: r.kind });
    }
  }
  return result;
}

function add(map: Map<string, Set<string>>, model: string, field: string): void {
  let set = map.get(model);
  if (!set) map.set(model, (set = new Set()));
  set.add(field);
}

function requireField(byName: Map<string, DiscoveredEntity>, model: string, field: string, option: string): void {
  const e = byName.get(model);
  if (!e) throw new TenantAIError('CONFIG', `${option}: model '${model}' is not in models: [...].`);
  if (!e.fields.some((f) => f.name === field) && !e.relations.some((r) => r.name === field)) {
    throw new TenantAIError('CONFIG', `${option}: '${model}.${field}' does not exist.`);
  }
}
