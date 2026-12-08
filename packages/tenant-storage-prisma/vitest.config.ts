import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    // The real-database tests share one SQLite file (test/test.db) — run files one at a time.
    fileParallelism: false,
  },
});
