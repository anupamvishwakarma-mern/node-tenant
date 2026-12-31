import Link from "next/link";
import { ArrowRight, Database, Layers, ShieldCheck } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { FlowDiagram } from "@/components/FlowDiagram";
import { CodeBlock } from "@/components/CodeBlock";
import { tenantJs } from "@/content/snippets";
import { ComingSoonBadge } from "@/components/ComingSoon";
import { comingSoon } from "@/content/roadmap";
import { TenantAiCard } from "@/components/TenantAiCard";
import { SITE_URL } from "@/content/site";

/** Structured data: tells search engines what this site and the project are. */
const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "WebSite", name: "node-tenant", url: SITE_URL },
    {
      "@type": "SoftwareSourceCode",
      name: "node-tenant",
      description: "Multi-tenancy for Node.js: MongoDB, PostgreSQL, MySQL, SQL Server and Prisma.",
      url: SITE_URL,
      codeRepository: "https://github.com/anupamvishwakarma-mern/node-tenant",
      programmingLanguage: "TypeScript",
      runtimePlatform: "Node.js",
      license: "https://opensource.org/licenses/MIT",
      author: { "@type": "Person", name: "Anupam Vishwakarma" },
    },
  ],
};

const features = [
  {
    icon: Layers,
    title: "3 lines to set up",
    text: "createTenant({ strategy, resolver, storage }) plus app.use(tenant.middleware()). Nothing to add in each route.",
  },
  {
    icon: ShieldCheck,
    title: "Safe by default",
    text: "A query without a tenant throws. It never leaks data. Slugs are checked before any database sees them.",
  },
  {
    icon: Database,
    title: "Grow when you need to",
    text: "Start with one shared database (tenantId). Move big customers to their own database later.",
  },
];

const packages = [
  ["tenant-core", "createTenant(), tenant.middleware(), tenant context, slug checks"],
  ["tenant-express", "Extra Express helpers: tenantMiddleware(), getCurrentTenant()"],
  ["tenant-mongoose", "tenantIdPlugin (shared DB) and useTenantModel (DB per tenant)"],
  ["tenant-mongodb", "createMongoAdapter(), or one database per tenant with the native driver"],
  ["tenant-storage-mongodb", "Saves the list of tenants in MongoDB: mongooseStorage()"],
];

const sqlPackages = [
  ["tenant-postgres", "PostgreSQL adapter: createPostgresAdapter()"],
  ["tenant-mysql", "MySQL adapter: createMysqlAdapter()"],
  ["tenant-sqlserver", "SQL Server adapter: createSqlServerAdapter()"],
];

const prismaPackages = [
  ["tenant-prisma", "Filters every Prisma query by tenant: createTenantIdClient()"],
  ["tenant-storage-prisma", "Saves the list of tenants with Prisma: createPrismaStorage()"],
];

const databases = ["MongoDB", "PostgreSQL", "MySQL", "SQL Server", "Prisma"];

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col bg-white">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <SiteHeader />

      {/* Hero */}
      <section className="border-b border-gray-200 bg-[#e6f6fc] px-4 py-16 sm:px-6 md:py-20">
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 md:grid-cols-2">
          <div>
            <h1 className="text-4xl font-extrabold leading-tight tracking-tight text-gray-900 sm:text-5xl">
              Multi-tenancy for Node.js, in 5 minutes
            </h1>
            <p className="mt-4 max-w-xl text-lg text-gray-600">
              One app, many customers. node-tenant finds the customer (tenant) of every request. Then every database
              query sees only that tenant&apos;s data.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-gray-700">Works with</span>
              {databases.map((db) => (
                <span
                  key={db}
                  className="rounded-full border border-[#087ea4]/30 bg-white px-3 py-1 text-sm font-medium text-[#087ea4]"
                >
                  {db}
                </span>
              ))}
            </div>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href="/docs/quick-start"
                className="inline-flex items-center rounded-md bg-[#087ea4] px-5 py-3 font-semibold text-white hover:bg-[#066787]"
              >
                5-Minute Quick Start <ArrowRight className="ml-1.5 h-4 w-4" />
              </Link>
              <Link
                href="/docs/strategy"
                className="inline-flex items-center rounded-md border border-gray-300 bg-white px-5 py-3 font-semibold text-gray-700 hover:bg-gray-50"
              >
                Which strategy?
              </Link>
              <Link
                href="/docs/database-support"
                className="inline-flex items-center rounded-md border border-gray-300 bg-white px-5 py-3 font-semibold text-gray-700 hover:bg-gray-50"
              >
                Database support
              </Link>
            </div>
          </div>
          <div className="min-w-0">
            <CodeBlock title="tenant.js" code={tenantJs} />
          </div>
        </div>
      </section>

      {/* What is this */}
      <section className="px-4 py-16 sm:px-6">
        <div className="mx-auto max-w-5xl">
          <h2 className="text-center text-3xl font-extrabold text-gray-900">What is this?</h2>
          <p className="mx-auto mt-3 max-w-2xl text-center text-gray-600">
            Every request goes through the same 4 steps. You write normal Express code and normal database queries.
            The library adds the tenant part.
          </p>
          <FlowDiagram />
          <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
            {features.map(({ icon: Icon, title, text }) => (
              <div key={title} className="rounded-xl border border-gray-200 bg-gray-50 p-6">
                <Icon className="mb-3 h-6 w-6 text-[#087ea4]" />
                <h3 className="mb-1 font-bold text-gray-900">{title}</h3>
                <p className="text-sm text-gray-600">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Packages */}
      <section className="border-t border-gray-200 bg-gray-50 px-4 py-16 sm:px-6">
        <div className="mx-auto max-w-5xl">
          <h2 className="text-3xl font-extrabold text-gray-900">Packages</h2>
          <h3 className="mt-6 text-lg font-bold text-gray-900">Core + MongoDB</h3>
          <p className="mt-1 text-gray-600">Start here. The 5-minute quick start uses these.</p>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {packages.map(([name, text]) => (
              <Link
                key={name}
                href={`/docs/${name}`}
                className="rounded-lg border border-gray-200 bg-white p-4 hover:border-[#087ea4]"
              >
                <div className="font-mono text-sm font-bold text-[#087ea4]">@node-tenant/{name}</div>
                <div className="mt-1 text-sm text-gray-600">{text}</div>
              </Link>
            ))}
          </div>
          <h3 className="mt-10 text-lg font-bold text-gray-900">SQL databases</h3>
          <p className="mt-1 text-gray-600">
            Same setup, one adapter per database. Switching databases changes only your setup file:{" "}
            <Link href="/docs/switching-databases" className="font-semibold text-[#087ea4] hover:underline">
              see how
            </Link>
            .
          </p>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {sqlPackages.map(([name, text]) => (
              <Link
                key={name}
                href={`/docs/${name}`}
                className="rounded-lg border border-gray-200 bg-white p-4 hover:border-[#087ea4]"
              >
                <div className="font-mono text-sm font-bold text-[#087ea4]">@node-tenant/{name}</div>
                <div className="mt-1 text-sm text-gray-600">{text}</div>
              </Link>
            ))}
          </div>
          <h3 className="mt-10 text-lg font-bold text-gray-900">Prisma</h3>
          <p className="mt-1 text-gray-600">Already using Prisma? Keep your client. Tested on Prisma 5, 6 and 7.</p>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {prismaPackages.map(([name, text]) => (
              <Link
                key={name}
                href={`/docs/${name}`}
                className="rounded-lg border border-gray-200 bg-white p-4 hover:border-[#087ea4]"
              >
                <div className="font-mono text-sm font-bold text-[#087ea4]">@node-tenant/{name}</div>
                <div className="mt-1 text-sm text-gray-600">{text}</div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Roadmap */}
      <section className="border-t border-gray-200 px-4 py-16 sm:px-6">
        <div className="mx-auto max-w-5xl">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-3xl font-extrabold text-gray-900">Coming soon</h2>
              <p className="mt-2 text-gray-600">Being built now — not ready for production yet.</p>
            </div>
            <Link href="/docs/roadmap" className="font-semibold text-[#087ea4] hover:underline">
              Full roadmap →
            </Link>
          </div>
          <div className="mt-6">
            <TenantAiCard />
          </div>
          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {comingSoon.map((item) => (
              <Link
                key={item.name}
                href={item.preview ?? `/docs/roadmap/${item.name}`}
                className="rounded-lg border border-dashed border-gray-300 p-4 hover:border-[#087ea4]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-sm font-bold text-gray-800">{item.name}</span>
                  <ComingSoonBadge />
                </div>
                <div className="mt-1 text-sm text-gray-600">{item.summary}</div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <footer className="border-t border-gray-200 px-4 py-8 text-center text-sm text-gray-500">
        MIT © Anupam Vishwakarma
      </footer>
    </div>
  );
}
