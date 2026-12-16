/**
 * The shared organization contract (tenant-core/testing) on createPrismaStorage + REAL PostgreSQL.
 * Opt-in: set TENANT_TEST_PG_URL (docker-compose.test.yml postgres; `pnpm test:adapters` sets it).
 * Uses its own throwaway database (dropped afterwards) with the tables of ../schema.prisma.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineOrganizationContractTests } from '@node-tenant/tenant-core/testing';
import { PrismaClient } from '../../test/generated/index.js';
import { createPrismaStorage } from '../index.js';

const URL_ENV = process.env['TENANT_TEST_PG_URL'];
const pkgDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DB_NAME = `prisma_orgs_${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
const dbUrl = () => {
  const u = new URL(URL_ENV!);
  u.pathname = `/${DB_NAME}`;
  return u.toString();
};
let prisma: PrismaClient;

defineOrganizationContractTests(
  { describe, it, expect, beforeAll, afterAll },
  {
    name: 'createPrismaStorage (real PostgreSQL)',
    skip: !URL_ENV,
    timeout: 120_000,
    createStorage: () => {
      const r = spawnSync('npx', ['prisma', 'db', 'push', '--schema', 'test/schema.prisma', '--skip-generate'], {
        cwd: pkgDir,
        env: { ...process.env, PRISMA_PG_URL: dbUrl() },
        encoding: 'utf8',
        shell: process.platform === 'win32',
      });
      if (r.status !== 0) throw new Error(`prisma db push failed:\n${r.stdout}\n${r.stderr}`);
      prisma = new PrismaClient({ datasourceUrl: dbUrl() });
      return createPrismaStorage(prisma as never);
    },
    close: async () => {
      await prisma?.$disconnect();
      const admin = new PrismaClient({ datasourceUrl: URL_ENV });
      await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${DB_NAME}" WITH (FORCE)`);
      await admin.$disconnect();
    },
  },
);
