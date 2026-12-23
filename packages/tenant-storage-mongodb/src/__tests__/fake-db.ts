import type { Db } from 'mongodb';

type Doc = Record<string, any>;

function matches(doc: Doc, query: Doc): boolean {
  return Object.entries(query).every(([k, v]) => {
    if (k === '$or') return (v as Doc[]).some((q) => matches(doc, q));
    return doc[k] === v;
  });
}

/** Minimal in-memory stand-in for the parts of `mongodb.Db` the storage adapter uses. */
export interface FakeIndex { collection: string; keys: Record<string, number>; unique: boolean }

export function createFakeDb(opts: { failCreateIndex?: boolean } = {}) {
  const collections = new Map<string, Doc[]>();
  const indexes: FakeIndex[] = [];
  const duplicate = () => Object.assign(new Error('E11000 duplicate key error'), { code: 11000 });
  const coll = (name: string) => {
    if (!collections.has(name)) collections.set(name, []);
    const docs = collections.get(name)!;
    return {
      async createIndex(keys: Record<string, number>, options: { unique?: boolean } = {}) {
        if (opts.failCreateIndex) throw duplicate();
        if (!indexes.some((i) => i.collection === name && JSON.stringify(i.keys) === JSON.stringify(keys))) {
          indexes.push({ collection: name, keys, unique: !!options.unique });
        }
        return Object.entries(keys).map(([k, v]) => `${k}_${v}`).join('_');
      },
      async insertOne(doc: Doc) {
        if (docs.some((d) => d['_id'] === doc['_id'])) throw duplicate();
        for (const ix of indexes.filter((i) => i.collection === name && i.unique)) {
          const fields = Object.keys(ix.keys);
          if (docs.some((d) => fields.every((f) => d[f] === doc[f]))) throw duplicate();
        }
        docs.push(structuredClone(doc));
        return { acknowledged: true, insertedId: doc['_id'] };
      },
      async findOne(q: Doc) {
        const d = docs.find((x) => matches(x, q));
        return d ? structuredClone(d) : null;
      },
      async updateOne(q: Doc, u: Doc) {
        const d = docs.find((x) => matches(x, q));
        if (d) Object.assign(d, u['$set']);
        return { matchedCount: d ? 1 : 0 };
      },
      async deleteOne(q: Doc) {
        const i = docs.findIndex((x) => matches(x, q));
        if (i >= 0) docs.splice(i, 1);
        return { deletedCount: i >= 0 ? 1 : 0 };
      },
      async deleteMany(q: Doc) {
        const before = docs.length;
        for (let i = docs.length - 1; i >= 0; i--) if (matches(docs[i]!, q)) docs.splice(i, 1);
        return { deletedCount: before - docs.length };
      },
      find(q: Doc) {
        let out = docs.filter((x) => matches(x, q)).map((d) => structuredClone(d));
        const cursor = {
          sort(spec: Record<string, 1 | -1>) {
            const [[key, dir]] = Object.entries(spec) as [[string, 1 | -1]];
            out.sort((a, b) => (a[key] < b[key] ? -dir : a[key] > b[key] ? dir : 0));
            return cursor;
          },
          limit(n: number) { out = out.slice(0, n); return cursor; },
          async toArray() { return out; },
        };
        return cursor;
      },
    };
  };
  return { db: { collection: coll } as unknown as Db, collections, indexes };
}
