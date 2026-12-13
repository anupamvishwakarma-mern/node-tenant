import { defineConfig } from 'tsup';

// One package, five entries. `splitting` (also for CJS) puts shared code in chunks, so every
// subpath uses the SAME core module (one TenantAIError class, one set of constants).
// Provider SDKs are never bundled: only ./mcp imports @modelcontextprotocol/sdk (optional peer).
// scripts/check-ai-imports.mjs checks the result.
export default defineConfig({
  entry: {
    index: 'src/index.ts',
    openai: 'src/openai/index.ts',
    anthropic: 'src/anthropic/index.ts',
    gemini: 'src/gemini/index.ts',
    mcp: 'src/mcp/index.ts',
  },
  format: ['esm', 'cjs'],
  dts: true,
  sourcemap: true,
  clean: true,
  splitting: true,
  // Never bundle a provider SDK: if one is ever imported, it shows up by name in the check.
  external: [/^@modelcontextprotocol\/sdk/, 'openai', /^@anthropic-ai\//, /^@google\/genai/],
});
