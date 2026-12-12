// Phase 1 security suite on REAL SQL databases through real Prisma clients:
// SQLite always; PostgreSQL, MySQL and SQL Server when TENANT_TEST_PG_URL / _MYSQL_URL / _MSSQL_URL are set
// (docker-compose.test.yml, `pnpm test:adapters`). Models are PLAIN (no tenant-prisma extension).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTenantAI } from '../gateway.js';
import { TenantAIError } from '../errors.js';
import { makePrismaBackend, prismaTargets } from './backends.js';
import { makeTenantSetup } from './helpers.js';
import { defineSecuritySuite } from './security-suite.js';

for (const target of prismaTargets()) {
  describe(target.name, () => {
    const prisma = target.create();
    defineSecuritySuite({ describe, it, expect, beforeAll, afterAll }, makePrismaBackend(prisma, target.name), false, { label: target.name });

    describe('prisma discovery', () => {
      afterAll(() => prisma.$disconnect());
      it('maps Prisma types and relations; refuses a model without tenantId', async () => {
        const { tenant } = await makeTenantSetup();
        const ai = createTenantAI({ tenant, models: [prisma.user, prisma.order] });
        const preview = ai.preview();
        expect(preview).toContain("User  (needs 'read' permission)");
        expect(preview).toContain('fields:    id:string, name:string, email:string, age:number, phone:string, createdAt:date');
        expect(preview).toContain('relations: orders -> Order[]');
        expect(preview).toContain('hidden:    tenantId, passwordHash, apiKey');
        expect(preview).toContain('relations: user -> User');
        expect(() => createTenantAI({ tenant, models: [prisma.user, prisma.country] })).toThrow(/Model 'Country' has no tenantId field/);
        expect(() => createTenantAI({ tenant, models: [prisma.country] })).toThrow(TenantAIError);
      });
    });
  });
}
