/**
 * Relations of every model: which columns hold a foreign key, and where they point.
 *
 * Read from the Prisma schema text that every generated client carries (Prisma 5, 6 and 7).
 * The runtime data model is only the fallback: Prisma 7 removed the foreign-key fields from it.
 */
export type Relation = {
  name: string;
  /** The related model. */
  type: string;
  isList: boolean;
  /** Foreign-key columns on THIS model (empty on the other side of the relation). */
  from: string[];
  /** The columns they point to on `type`. */
  to: string[];
  /** The other side of the relation. */
  inverse?: Relation;
};

type RuntimeField = {
  relationName?: string;
  name: string; kind: string; type: string; isList?: boolean; relationFromFields?: string[]; relationToFields?: string[];
};
export type RuntimeModels = Record<string, { fields: RuntimeField[] }>;

/** Remove comments, but not a `//` inside a string such as "https://...". */
const stripComments = (schema: string) =>
  schema.replace(/"(?:\\.|[^"\\\n])*"|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (m) => (m[0] === '"' ? '""' : '')); // text in quotes may contain `)` or `//`; its value is not needed

const nameList = (args: string, key: string) =>
  (new RegExp(`\\b${key}\\s*:\\s*\\[([^\\]]*)\\]`).exec(args)?.[1] ?? '').split(',').map((s) => s.trim()).filter(Boolean);

function fromSchema(schema: string, models: RuntimeModels): Map<string, Map<string, Relation>> {
  const out = new Map<string, Map<string, Relation>>();
  for (const [, model, body] of stripComments(schema).matchAll(/^\s*(?:model|view)\s+(\w+)\s*\{([\s\S]*?)^\s*\}/gm)) {
    const relations = new Map<string, Relation>();
    for (const m of body!.matchAll(/^[ \t]*(\w+)[ \t]+(\w+)(\[\]|\?)?([^\n]*?@relation\s*\(([^)]*)\))?/gm)) {
      const [, name, type, modifier, , args = ''] = m;
      if (!models[type!]) continue; // a scalar or an enum
      relations.set(name!, {
        name: name!, type: type!, isList: modifier === '[]', from: nameList(args, 'fields'), to: nameList(args, 'references'),
      });
    }
    out.set(model!, relations);
  }
  return out;
}

const unreadable = (model: string, name: string) =>
  new Error(
    `[tenant-prisma] Could not read the relation ${model}.${name} from the Prisma client. ` +
      'Refusing to create a client that cannot check relations between tenants.',
  );

export function readRelations(client: Record<string, any>, models: RuntimeModels): Map<string, Map<string, Relation>> {
  const schema = client['_engineConfig']?.inlineSchema as unknown;
  const composite = client['_runtimeDataModel']?.types as Record<string, unknown> | undefined;
  const parsed = typeof schema === 'string' ? fromSchema(schema, models) : undefined;
  const out = new Map<string, Map<string, Relation>>();
  for (const [model, { fields }] of Object.entries(models)) {
    const relations = new Map<string, Relation>();
    for (const f of fields) {
      if (f.kind !== 'object' || composite?.[f.type]) continue; // a composite type (MongoDB) is not a relation
      const known = parsed?.get(model)?.get(f.name);
      if (known) relations.set(f.name, known);
      else if (f.relationFromFields && f.isList !== undefined) {
        relations.set(f.name, { name: f.name, type: f.type, isList: f.isList, from: f.relationFromFields, to: f.relationToFields ?? [] });
      } else {
        throw unreadable(model, f.name);
      }
    }
    out.set(model, relations);
  }
  for (const [model, { fields }] of Object.entries(models)) {
    for (const rel of out.get(model)!.values()) {
      const relationName = fields.find((f) => f.name === rel.name)?.relationName;
      const other = models[rel.type]?.fields.find(
        (f) => f.kind === 'object' && f.type === model && f.relationName === relationName && !(rel.type === model && f.name === rel.name),
      );
      rel.inverse = other && out.get(rel.type)!.get(other.name);
      // One side must hold the foreign key, except in a many-to-many relation. If none does, it was read wrongly.
      if (!rel.from.length && !rel.inverse?.from.length && !(rel.isList && rel.inverse?.isList)) throw unreadable(model, rel.name);
    }
  }
  return out;
}
