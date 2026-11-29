export type RoadmapItem = { name: string; summary: string; details: string[]; preview?: string };

/** OPTIONAL packages — coming soon. Keep in sync with README.md "Roadmap / Coming Soon". */
export const comingSoon: RoadmapItem[] = [
  {
    name: "tenant-prisma",
    summary: "Filters your Prisma queries by tenant, automatically.",
    preview: "/docs/tenant-prisma",
    details: [
      "A tenant-aware Prisma client: findMany, create, update and delete are scoped to the current tenant.",
      "Works with the tenantId strategy (shared tables) and with schema / database per tenant.",
    ],
  },
  {
    name: "tenant-storage-prisma",
    summary: "Saves the list of tenants in your SQL database, using Prisma.",
    details: [
      "Same job as tenant-storage-mongodb, but for PostgreSQL, MySQL or SQL Server via Prisma.",
      "Ships a ready-made Prisma schema for the tenants, domains and audit log tables.",
    ],
  },
  {
    name: "tenant-postgres",
    summary: "Gives each tenant its own PostgreSQL schema or database.",
    details: [
      "Creates a schema (or a database) when a tenant is created and drops it when the tenant is deleted.",
      "Switches the search_path per request so the same SQL runs on the right tenant.",
    ],
  },
  {
    name: "tenant-nestjs",
    summary: "Adds tenants to NestJS apps with a module and a decorator.",
    details: [
      "TenantModule.forRoot() wires createTenant() into the NestJS dependency injection system.",
      "Read the current tenant in any controller or service with a decorator.",
    ],
  },
  {
    name: "tenant-next",
    summary: "Finds the tenant in Next.js middleware and pages.",
    details: [
      "Resolve the tenant from subdomain, domain, header or path in Next.js middleware.",
      "Helpers to read the tenant in App Router route handlers and server components.",
    ],
  },
  {
    name: "tenant-cli",
    summary: "Creates, lists and deletes tenants from your terminal.",
    details: [
      "Terminal commands for everyday tenant work. No admin panel needed.",
      "Runs migrations and seeds for one tenant or all tenants.",
    ],
  },
];
