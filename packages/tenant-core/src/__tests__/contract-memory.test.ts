/** The shared contract suite, run against the in-memory reference adapter in 3 shapes. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createMemoryAdapter, defineAdapterContractTests } from '../testing.js';

const api = { describe, it, expect, beforeAll, afterAll };

defineAdapterContractTests(api, { name: 'memory (all capabilities)', createAdapter: () => createMemoryAdapter() });

defineAdapterContractTests(api, {
  name: 'memory shaped like MySQL (no schema strategy)',
  createAdapter: () =>
    createMemoryAdapter({
      displayName: 'MySQL-like',
      capabilities: { schema: false },
      unsupportedReason: { schema: 'schemas are databases' },
    }),
});

defineAdapterContractTests(api, {
  name: 'memory shaped like MongoDB (external migrations, no schema)',
  createAdapter: () => createMemoryAdapter({ capabilities: { schema: false, migrations: 'external' } }),
});
