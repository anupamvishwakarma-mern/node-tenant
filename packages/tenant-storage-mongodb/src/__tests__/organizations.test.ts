/**
 * The shared organization contract (tenant-core/testing) on a REAL MongoDB.
 * Skipped unless TENANT_TEST_MONGO_URI is set. Uses a throwaway database, dropped afterwards.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { MongoClient } from 'mongodb';
import { defineOrganizationContractTests } from '@node-tenant/tenant-core/testing';
import { createMongoStorage } from '../index.js';

const URI = process.env['TENANT_TEST_MONGO_URI'];
const DB_NAME = `nt_storage_orgs_${process.pid}`;
let client: MongoClient;

defineOrganizationContractTests(
  { describe, it, expect, beforeAll, afterAll },
  {
    name: 'createMongoStorage (real MongoDB)',
    skip: !URI,
    createStorage: async () => {
      client = await new MongoClient(URI!).connect();
      return createMongoStorage(client.db(DB_NAME));
    },
    close: async () => {
      await client?.db(DB_NAME).dropDatabase();
      await client?.close();
    },
  },
);
