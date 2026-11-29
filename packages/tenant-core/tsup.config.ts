import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts', 'src/testing.ts', 'src/sql.ts'],
  format: ['esm', 'cjs'],
  dts: true,
  splitting: false,
  sourcemap: true,
  clean: true,
  treeshake: true,
  // testing.ts imports the main entry by package name — keep it external (no duplicate classes).
  external: ['@node-tenant/tenant-core'],
});
