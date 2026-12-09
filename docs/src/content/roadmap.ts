export type RoadmapItem = { name: string; summary: string; details: string[]; preview?: string };

/** OPTIONAL packages — coming soon. Keep in sync with README.md "Roadmap / Coming Soon". */
export const comingSoon: RoadmapItem[] = [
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
