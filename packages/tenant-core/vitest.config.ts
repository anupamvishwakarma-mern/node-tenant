import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  resolve: {
    // src/testing.ts imports '@node-tenant/tenant-core' — use src in core's own tests.
    alias: { '@node-tenant/tenant-core': fileURLToPath(new URL('./src/index.ts', import.meta.url)) },
  },
  test: {
    pool: 'forks',
    include: ['src/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.test.ts', 'src/__tests__/**'],
    },
  },
});
