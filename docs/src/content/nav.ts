import { comingSoon } from "./roadmap";

export type NavItem = { href: string; label: string; badge?: string };
export type NavGroup = { title: string; items: NavItem[] };

export const docsNav: NavGroup[] = [
  {
    title: "Getting started",
    items: [
      { href: "/docs", label: "1. What is this?" },
      { href: "/docs/quick-start", label: "2. 5-Minute Quick Start" },
      { href: "/docs/strategy", label: "3. Which strategy?" },
      { href: "/docs/common-tasks", label: "4. Common Tasks" },
      { href: "/docs/organizations", label: "Organizations" },
    ],
  },
  {
    title: "Databases",
    items: [
      { href: "/docs/database-support", label: "Database Support" },
      { href: "/docs/switching-databases", label: "Switching Databases" },
      { href: "/docs/mongodb-packages", label: "MongoDB: which package?" },
    ],
  },
  {
    title: "Packages",
    items: [
      { href: "/docs/tenant-core", label: "tenant-core" },
      { href: "/docs/tenant-express", label: "tenant-express" },
      { href: "/docs/tenant-mongoose", label: "tenant-mongoose" },
      { href: "/docs/tenant-mongodb", label: "tenant-mongodb" },
      { href: "/docs/tenant-storage-mongodb", label: "tenant-storage-mongodb" },
      { href: "/docs/tenant-postgres", label: "tenant-postgres" },
      { href: "/docs/tenant-mysql", label: "tenant-mysql" },
      { href: "/docs/tenant-sqlserver", label: "tenant-sqlserver" },
      { href: "/docs/tenant-prisma", label: "tenant-prisma" },
      { href: "/docs/tenant-storage-prisma", label: "tenant-storage-prisma" },
    ],
  },
  {
    title: "Releases and roadmap",
    items: [
      { href: "/docs/changelog", label: "Changelog" },
      { href: "/docs/roadmap", label: "Coming soon" },
      { href: "/docs/tenant-ai", label: "@node-tenant/ai ✨", badge: "beta" },
      { href: "/docs/tenant-ai/quick-start", label: "↳ AI Quick Start" },
      { href: "/docs/tenant-ai/security", label: "↳ AI Security Model" },
      { href: "/docs/tenant-ai/features", label: "↳ Redact, definitions, …" },
      { href: "/docs/tenant-ai/providers", label: "↳ AI providers, MCP" },
      { href: "/docs/tenant-ai/production", label: "↳ Production checklist" },
      ...comingSoon
        .filter((i) => !i.preview)
        .map((i) => ({ href: `/docs/roadmap/${i.name}`, label: i.name, badge: "soon" })),
    ],
  },
];
