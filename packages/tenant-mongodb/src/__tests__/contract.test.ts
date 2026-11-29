/**
 * Shared TenantDBAdapter contract suite against a REAL MongoDB.
 * Skipped unless TENANT_TEST_MONGO_URI is set (e.g. mongodb://127.0.0.1:27017).
 * Uses throwaway databases (ct<run>_*) that are dropped at the end.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { MongoClient } from 'mongodb';
import { defineAdapterContractTests } from '@node-tenant/tenant-core/testing';
import { createMongoAdapter } from '../index.js';

const URI = process.env['TENANT_TEST_MONGO_URI'];
const prefixes: string[] = [];

defineAdapterContractTests(
  { describe, it, expect, beforeAll, afterAll },
  {
    name: 'mongodb',
    skip: !URI,
    createAdapter: ({ dbPrefix }) => {
      prefixes.push(dbPrefix);
      return createMongoAdapter({ connection: `${URI}/${dbPrefix}control`, dbPrefix });
    },
  },
);

afterAll(async () => {
  if (!URI) return;
  const client = await new MongoClient(URI).connect();
  const { databases } = await client.db().admin().listDatabases();
  for (const { name } of databases) {
    if (prefixes.some((p) => name.startsWith(p))) await client.db(name).dropDatabase();
  }
  await client.close();
});
