import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    // The Prisma tests share one SQLite file (test/test.db) — run files one at a time.
    fileParallelism: false,
    // One child process per test file. Several native Prisma engines (SQLite, PG, MySQL, MSSQL)
    // in one reused worker THREAD crashed Node on Windows (0xC0000005) in the full run.
    pool: 'forks',
    // The provider and MCP suites run every security test through a simulated server.
    testTimeout: 30_000,
  },
});
