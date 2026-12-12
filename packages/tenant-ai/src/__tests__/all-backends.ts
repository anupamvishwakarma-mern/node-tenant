/** Run the security suite on EVERY available database (used by tenant-ai and the provider packages). */
import type { Vitest } from './vitest-types.js';
import { makeMongooseBackend, makePrismaBackend, MONGO_URI, prismaTargets } from './backends.js';
import { defineSecuritySuite, type SuiteOptions } from './security-suite.js';

export function defineSuiteOnAllBackends(v: Vitest, options: SuiteOptions & { label: string }): void {
  for (const target of prismaTargets()) {
    v.describe(target.name, () => {
      const prisma = target.create();
      defineSecuritySuite(v, makePrismaBackend(prisma, target.name), false, { ...options, label: `${target.name} via ${options.label}` });
    });
  }
  v.describe('mongoose', () => {
    defineSecuritySuite(v, makeMongooseBackend, !MONGO_URI, { ...options, label: `mongoose via ${options.label}` });
  });
}
