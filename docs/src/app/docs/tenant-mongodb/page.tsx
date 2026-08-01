"use client";
/* eslint-disable react/no-unescaped-entities */

import React, { useState } from "react";
import Link from "next/link";
import {
  Database,
  Copy,
  Check,
  ArrowLeft,
  Layers,
  Zap,
  BookOpen,
  Code,
  GitBranch,
  Terminal,
  ChevronRight,
  AlertCircle,
  Info,
  Lightbulb,
  ArrowRight,
  Box,
  Cpu,
  RefreshCw,
  Package,
  Home,
  ExternalLink,
} from "lucide-react";
import Image from "next/image";

// ─── Reusable Code Snippet with copy button ───────────────────────────────────
const CodeSnippet: React.FC<{ code: string; lang?: string }> = ({
  code,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const highlightCode = (raw: string) =>
    raw.split("\n").map((line, idx) => {
      if (line.trim().startsWith("//") || line.trim().startsWith("#")) {
        return (
          <span key={idx} className="hl-comment">
            {line}
            {"\n"}
          </span>
        );
      }
      const keywords = [
        "import", "from", "const", "let", "await", "async", "function", "export",
        "class", "new", "return", "type", "interface", "extends", "true", "false",
        "default", "switch", "case", "if", "else", "try", "catch", "throw",
      ];
      const parts = line.split(/(\s+|=|\{|\}|\(|\)|\.|\;|\,|\<|\>)/);
      const highlighted = parts.map((part, pIdx) => {
        if (keywords.includes(part))
          return <span key={pIdx} className="hl-keyword">{part}</span>;
        if ((part.startsWith('"') && part.endsWith('"')) ||
          (part.startsWith("'") && part.endsWith("'")))
          return <span key={pIdx} className="hl-string">{part}</span>;
        if (/^\d+$/.test(part))
          return <span key={pIdx} className="hl-number">{part}</span>;
        return part;
      });
      return (
        <span key={idx}>
          {highlighted}
          {"\n"}
        </span>
      );
    });

  return (
    <div className="relative group my-4">
      <button
        onClick={handleCopy}
        className="absolute right-3 top-3 z-10 p-1.5 rounded border border-gray-200 bg-white text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition-colors"
        title="Copy code"
      >
        {copied ? (
          <Check className="w-4 h-4 text-green-600" />
        ) : (
          <Copy className="w-4 h-4" />
        )}
      </button>
      <pre>
        <code>{highlightCode(code)}</code>
      </pre>
    </div>
  );
};

// ─── Alert boxes ──────────────────────────────────────────────────────────────
const Alert: React.FC<{
  type: "note" | "tip" | "warning";
  children: React.ReactNode;
}> = ({ type, children }) => {
  const map = {
    note: {
      cls: "alert-note",
      Icon: Info,
      label: "Note",
    },
    tip: {
      cls: "alert-tip",
      Icon: Lightbulb,
      label: "Tip",
    },
    warning: {
      cls: "alert-warning",
      Icon: AlertCircle,
      label: "Warning",
    },
  };
  const { cls, Icon, label } = map[type];
  return (
    <div className={`alert ${cls} flex gap-3`}>
      <Icon className="w-4 h-4 mt-0.5 shrink-0" />
      <div>
        <strong>{label}: </strong>
        {children}
      </div>
    </div>
  );
};

// ─── Section anchor heading ────────────────────────────────────────────────────
const SectionHeading: React.FC<{
  id: string;
  level?: 2 | 3;
  icon?: React.ReactNode;
  children: React.ReactNode;
}> = ({ id, level = 2, icon, children }) => {
  const Tag = level === 2 ? "h2" : "h3";
  const size = level === 2 ? "text-2xl font-bold mb-4" : "text-lg font-semibold mt-8 mb-3";
  return (
    <Tag id={id} className={`${size} flex items-center gap-2 scroll-mt-24`}>
      {icon}
      {children}
    </Tag>
  );
};

// ─── Comparison table row ─────────────────────────────────────────────────────
const CompRow: React.FC<{
  feature: string;
  mongodb: React.ReactNode;
  mongoose: React.ReactNode;
}> = ({ feature, mongodb, mongoose }) => (
  <tr className="border-b border-gray-100 hover:bg-gray-50 transition-colors">
    <td className="py-3 px-4 font-medium text-sm text-gray-800">{feature}</td>
    <td className="py-3 px-4 text-sm text-gray-700">{mongodb}</td>
    <td className="py-3 px-4 text-sm text-gray-700">{mongoose}</td>
  </tr>
);

const Check2 = () => <span className="text-green-600 font-bold">✓</span>;
const Cross = () => <span className="text-red-400 font-bold">✕</span>;

// ─── TOC sidebar items ─────────────────────────────────────────────────────────
const toc = [
  { id: "overview", label: "Overview" },
  { id: "comparison", label: "Side-by-Side Comparison" },
  { id: "tenant-mongodb", label: "tenant-mongodb" },
  { id: "mongodb-install", label: "  Installation", indent: true },
  { id: "mongodb-how", label: "  How It Works", indent: true },
  { id: "mongodb-api", label: "  API Reference", indent: true },
  { id: "mongodb-examples", label: "  Code Examples", indent: true },
  { id: "tenant-mongoose", label: "tenant-mongoose" },
  { id: "mongoose-install", label: "  Installation", indent: true },
  { id: "mongoose-how", label: "  How It Works", indent: true },
  { id: "mongoose-api", label: "  API Reference", indent: true },
  { id: "mongoose-examples", label: "  Code Examples", indent: true },
  { id: "strategies", label: "Multi-Tenant Strategies" },
  { id: "decision", label: "Which One Should I Use?" },
  { id: "combined", label: "Using Both Together" },
];

// ═══════════════════════════════════════════════════════════════════════════════
//  PAGE
// ═══════════════════════════════════════════════════════════════════════════════
export default function MongoTenantPage() {
  const [pkgMgr, setPkgMgr] = useState<"npm" | "pnpm" | "yarn">("npm");
  const [activeTab, setActiveTab] = useState<"mongodb" | "mongoose">("mongodb");

  const installCmd = (pkg: string) => {
    if (pkgMgr === "npm") return `npm install ${pkg}`;
    if (pkgMgr === "pnpm") return `pnpm add ${pkg}`;
    return `yarn add ${pkg}`;
  };

  return (
    <div className="min-h-screen flex flex-col font-sans">
      <header className="sticky top-0 z-40 w-full border-b border-gray-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-6">
          <div className="flex items-center gap-3">
            <Link href="/" className="flex items-center hover:opacity-95 transition-opacity">
              <div className="flex h-10 w-10 items-center justify-center">
                <Image src="/mono.png" alt="Node Tenant Logo" width={40} height={40} />
              </div>
              <span className="font-bold text-lg tracking-tight text-primary">node-</span>
              <span className="font-bold text-lg tracking-tight text-secondary">tenant</span>
            </Link>
          </div>
          <div className="flex items-center gap-6">
            <Link href="/" className="flex items-center gap-1 text-sm font-semibold text-gray-600 hover:text-[#087ea4] transition-colors">
              <Home className="w-4 h-4" /> Home
            </Link>
            <Link href="/docs" className="flex items-center gap-1 text-sm font-semibold text-gray-600 hover:text-[#087ea4] transition-colors">
              <BookOpen className="w-4 h-4" /> Docs
            </Link>
            <a href="https://github.com" target="_blank" rel="noreferrer" className="hidden sm:flex items-center gap-1.5 text-sm font-semibold text-gray-600 hover:text-gray-900 transition-colors">
              GitHub <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </header>
      <div className="flex flex-1">
        <div className="docs-container">
          {/* ── Left TOC sidebar ─────────────────────────────────────────────── */}
          <aside className="docs-sidebar hidden md:block px-5 py-8">
            <p className="text-xs font-semibold uppercase tracking-widest text-gray-400 mb-4">
              On this page
            </p>
            <nav className="space-y-1">
              {toc.map((item) => (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  className={`flex items-center gap-1 text-sm py-1 rounded transition-colors hover:text-[#087ea4] ${item.indent
                      ? "pl-4 text-gray-500"
                      : "text-gray-700 font-medium"
                    }`}
                >
                  {!item.indent && (
                    <ChevronRight className="w-3 h-3 text-gray-400 shrink-0" />
                  )}
                  {item.label}
                </a>
              ))}
            </nav>

            <div className="mt-8 pt-6 border-t border-gray-200">
              <Link
                href="/docs"
                className="flex items-center gap-2 text-sm text-gray-500 hover:text-[#087ea4] transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                Back to Docs
              </Link>
            </div>
          </aside>

          {/* ── Main content ─────────────────────────────────────────────────── */}
          <main className="docs-content mx-auto">

            {/* Breadcrumb */}
            <nav className="flex items-center gap-2 text-sm text-gray-400 mb-6">
              <Link href="/docs" className="hover:text-[#087ea4] transition-colors">Docs</Link>
              <ChevronRight className="w-3 h-3" />
              <span className="text-gray-700 font-medium">MongoDB Packages</span>
            </nav>

            {/* Page hero */}
            <div className="flex items-start gap-4 mb-8">
              <div className="w-12 h-12 rounded-xl bg-green-50 border border-green-100 flex items-center justify-center shrink-0">
                <Database className="w-6 h-6 text-green-600" />
              </div>
              <div>
                <h1 className="text-3xl font-bold text-gray-900 mb-2">
                  MongoDB Packages
                </h1>
                <p className="text-gray-600 leading-relaxed max-w-2xl">
                  <code>@node-tenant</code> ships <strong>two</strong> separate MongoDB
                  packages — one for the raw native driver and one for the Mongoose ODM.
                  This page covers both in full detail: architecture, API surface,
                  multi-tenancy strategies, and complete real-world examples.
                </p>
              </div>
            </div>

            {/* Package badges */}
            <div className="flex flex-wrap gap-3 mb-10">
              {[
                { name: "@node-tenant/tenant-mongodb", color: "blue" },
                { name: "@node-tenant/tenant-mongoose", color: "green" },
              ].map((pkg) => (
                <span
                  key={pkg.name}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-mono font-semibold border ${pkg.color === "blue"
                      ? "bg-blue-50 border-blue-200 text-blue-700"
                      : "bg-green-50 border-green-200 text-green-700"
                    }`}
                >
                  <Package className="w-3 h-3" />
                  {pkg.name}
                </span>
              ))}
            </div>

            {/* ── OVERVIEW ─────────────────────────────────────────────────────── */}
            <section id="overview">
              <SectionHeading id="overview" icon={<BookOpen className="text-[#087ea4] w-6 h-6" />}>
                Overview
              </SectionHeading>

              <p className="text-gray-700 mb-4 leading-relaxed">
                <strong>What are these packages?</strong> If you want every single one of your customers to have their own completely separate MongoDB database (this is called <strong>database-per-tenant isolation</strong>), you need a way to easily switch databases. <code>@node-tenant</code> provides two separate packages to help you do this, depending on how you like to write your code:
              </p>

              <Alert type="warning">
                These packages only handle the "Data Plane" (creating databases and switching between them). You still need <Link href="/docs/tenant-core" className="text-[#087ea4] hover:underline font-semibold">@node-tenant/tenant-core</Link> to manage the master list of customers.
              </Alert>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-6 mt-4">
                {/* mongodb card */}
                <div className="rounded-xl border border-blue-200 bg-blue-50 p-5">
                  <div className="flex items-center gap-2 mb-3">
                    <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center">
                      <Database className="w-4 h-4 text-white" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-widest text-blue-400">
                        Low-level
                      </p>
                      <p className="font-bold text-gray-900 text-sm font-mono">
                        tenant-mongodb
                      </p>
                    </div>
                  </div>
                  <p className="text-sm text-gray-700 mb-3">
                    <strong>What it is:</strong> A wrapper around the official, raw <code>mongodb</code> driver. <br />
                    <strong>Why use it:</strong> Gives you total, unrestricted access to the database without any extra overhead. <br />
                    <strong>When to use it:</strong> When you need to run complex, custom MongoDB aggregations, or if you don't like using schemas.
                  </p>
                </div>

                {/* mongoose card */}
                <div className="rounded-xl border border-green-200 bg-green-50 p-5">
                  <div className="flex items-center gap-2 mb-3">
                    <div className="w-8 h-8 rounded-lg bg-green-600 flex items-center justify-center">
                      <Layers className="w-4 h-4 text-white" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-widest text-green-400">
                        High-level ODM
                      </p>
                      <p className="font-bold text-gray-900 text-sm font-mono">
                        tenant-mongoose
                      </p>
                    </div>
                  </div>
                  <p className="text-sm text-gray-700 mb-3">
                    <strong>What it is:</strong> A multi-tenant extension for <strong>Mongoose</strong>. <br />
                    <strong>Why use it:</strong> Gives you all the magic of Mongoose (schemas, validation, hooks, <code>.populate()</code>) automatically scoped to the right customer's database. <br />
                    <strong>When to use it:</strong> If your app is already built using Mongoose models.
                  </p>
                </div>
              </div>

              <Alert type="note">
                These packages are <strong>not alternatives for the same use case</strong>.
                <code>tenant-mongodb</code> is a "Database Adapter" that manages the <em>tenant lifecycle</em> (actually creating or deleting the MongoDB databases when a customer signs up). <code>tenant-mongoose</code> is just a helper that manages <em>per-request query routing</em>. You will usually use <strong>both</strong> together!
              </Alert>
            </section>

            <hr className="my-10 border-gray-100" />

            {/* ── COMPARISON TABLE ──────────────────────────────────────────────── */}
            <section id="comparison">
              <SectionHeading
                id="comparison"
                icon={<GitBranch className="text-[#087ea4] w-6 h-6" />}
              >
                Side-by-Side Comparison
              </SectionHeading>

              <div className="overflow-x-auto rounded-xl border border-gray-200 mb-6">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-gray-50 border-b border-gray-200">
                      <th className="py-3 px-4 text-sm font-semibold text-gray-700 w-48">Feature</th>
                      <th className="py-3 px-4 text-sm font-semibold text-blue-700">
                        <span className="flex items-center gap-2">
                          <Database className="w-4 h-4" /> tenant-mongodb
                        </span>
                      </th>
                      <th className="py-3 px-4 text-sm font-semibold text-green-700">
                        <span className="flex items-center gap-2">
                          <Layers className="w-4 h-4" /> tenant-mongoose
                        </span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <CompRow feature="Underlying library" mongodb={<code>mongodb</code>} mongoose={<code>mongoose</code>} />
                    <CompRow feature="Abstraction level" mongodb="Low — raw driver" mongoose="High — ODM" />
                    <CompRow feature="Schemas & validation" mongodb={<Cross />} mongoose={<Check2 />} />
                    <CompRow feature="pre / post hooks" mongodb={<Cross />} mongoose={<Check2 />} />
                    <CompRow feature="populate() / virtuals" mongodb={<Cross />} mongoose={<Check2 />} />
                    <CompRow feature="Typed models" mongodb="Manual" mongoose={<><Check2 /> Generic <code>Model&lt;T&gt;</code></>} />
                    <CompRow feature="Returns" mongodb={<code>Db</code>} mongoose={<><code>Connection</code> / <code>Model&lt;T&gt;</code></>} />
                    <CompRow feature="Tenant lifecycle (create/delete)" mongodb={<Check2 />} mongoose={<Cross />} />
                    <CompRow feature="Connection pool cache" mongodb="Manual" mongoose={<><Check2 /> Built-in</>} />
                    <CompRow feature="Multi-tenant strategy" mongodb="DB per tenant" mongoose="DB per tenant (via connection)" />
                    <CompRow feature="Context-aware routing" mongodb="Manual" mongoose={<><Check2 /> Auto via <code>TenantContextManager</code></>} />
                    <CompRow feature="Best for" mongodb="Custom aggregations, raw queries" mongoose="Schema-driven Mongoose apps" />
                  </tbody>
                </table>
              </div>
            </section>

            <hr className="my-10 border-gray-100" />

            {/* ══════════════════════════════════════════════════════════════════
            tenant-mongodb
        ═══════════════════════════════════════════════════════════════════ */}
            <section id="tenant-mongodb">
              <div className="flex items-center gap-3 mb-6">
                <div className="w-10 h-10 rounded-lg bg-blue-600 flex items-center justify-center">
                  <Database className="w-5 h-5 text-white" />
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-widest text-blue-400 mb-0.5">Package</p>
                  <h2 className="text-2xl font-bold text-gray-900">tenant-mongodb</h2>
                </div>
              </div>

              <p className="text-gray-700 mb-5 leading-relaxed">
                <code>@node-tenant/tenant-mongodb</code> is a{" "}
                <strong>DatabaseAdapter</strong> implementation that sits at the
                tenant lifecycle layer. It uses the official{" "}
                <a href="https://www.npmjs.com/package/mongodb" className="text-[#087ea4] hover:underline" target="_blank" rel="noopener noreferrer">
                  mongodb
                </a>{" "}
                npm driver directly — no Mongoose, no ODM. Each tenant gets an
                isolated MongoDB database named <code>{"{prefix}"}{"{slug}"}</code>{" "}
                (default: <code>tenant_acme</code>).
              </p>

              {/* Install */}
              <SectionHeading id="mongodb-install" level={3} icon={<Terminal className="w-5 h-5 text-gray-500" />}>
                Installation
              </SectionHeading>

              <div className="flex border-b border-gray-200 mb-0 bg-gray-50 px-1 pt-1 rounded-t-lg gap-1">
                {(["npm", "pnpm", "yarn"] as const).map((pm) => (
                  <button
                    key={pm}
                    onClick={() => setPkgMgr(pm)}
                    className={`px-4 py-2 text-sm font-medium rounded-t-md transition-all ${pkgMgr === pm
                        ? "bg-white shadow-sm text-[#087ea4] border-b-2 border-[#087ea4]"
                        : "text-gray-500 hover:text-gray-800"
                      }`}
                  >
                    {pm}
                  </button>
                ))}
              </div>
              <CodeSnippet
                code={`${installCmd("@node-tenant/tenant-core")}
${installCmd("@node-tenant/tenant-mongodb")}
${installCmd("mongodb")}  # peer dependency`}
              />

              {/* How it works */}
              <SectionHeading id="mongodb-how" level={3} icon={<Cpu className="w-5 h-5 text-gray-500" />}>
                How It Works
              </SectionHeading>

              <p className="text-gray-700 mb-4 leading-relaxed">
                <strong>How does it actually work?</strong> Whenever a new customer signs up, this package tells your MongoDB server: "Hey, create a brand new database for this guy!". When that customer later visits your website, the <code>@node-tenant/tenant-express</code> middleware figures out who they are. Then, <code>tenant-mongodb</code> steps in and gives you a direct connection strictly to that customer's database.
              </p>

              <div className="bg-blue-50 border-l-4 border-blue-500 p-4 mb-4">
                <h4 className="font-bold text-blue-800 mb-1">Real-world Analogy</h4>
                <p className="text-sm text-blue-900">
                  Imagine you rent out storage units. <code>tenant-mongodb</code> is the manager who builds a brand new storage unit every time someone rents one (Provisioning). When a renter shows up (HTTP Request), the manager hands them the exact key (the <code>Db</code> object) that ONLY opens their specific unit, making it physically impossible for them to accidentally open someone else's unit!
                </p>
              </div>

              {/* Architecture diagram (ASCII art in code block) */}
              <CodeSnippet
                code={`// Step 1: User visits "acme.myapp.com"
//       │
//       ▼
// Step 2: TenantMiddleware sees "acme", checks the Master List
//       │
//       ▼
// Step 3: TenantContextManager securely locks the request to "acme"
//       │
//       ├─► dbAdapter.switchTenant(activeTenant)
//       │        └─► Returns: client.db("tenant_acme")
//       │
//       └─► Step 4: Your route handler uses that specific database!`}
              />

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 my-6">
                {[
                  { icon: <Box className="w-5 h-5 text-blue-500" />, title: "DB isolation", desc: "One MongoDB database per tenant — zero risk of data leaking across tenants." },
                  { icon: <Zap className="w-5 h-5 text-yellow-500" />, title: "Zero overhead", desc: "No ODM layer. Direct driver access means maximum query flexibility." },
                  { icon: <RefreshCw className="w-5 h-5 text-purple-500" />, title: "Lifecycle hooks", desc: "Full create, delete, migrate, and seed hooks for tenant provisioning workflows." },
                ].map((f) => (
                  <div key={f.title} className="rounded-lg border border-gray-200 p-4 bg-gray-50">
                    <div className="mb-2">{f.icon}</div>
                    <p className="font-semibold text-sm text-gray-800 mb-1">{f.title}</p>
                    <p className="text-xs text-gray-600">{f.desc}</p>
                  </div>
                ))}
              </div>

              {/* API Reference */}
              <SectionHeading id="mongodb-api" level={3} icon={<Code className="w-5 h-5 text-gray-500" />}>
                API Reference
              </SectionHeading>

              <div className="space-y-4 mb-6">
                {[
                  {
                    sig: "createMongoDBDatabaseAdapter(options)",
                    returns: "DatabaseAdapter",
                    desc: "Factory function. Creates the adapter from a connected MongoClient.",
                    params: [
                      { name: "options.client", type: "MongoClient", desc: "A connected MongoClient instance." },
                      { name: "options.dbPrefix", type: "string?", desc: "Prefix for database names. Default: 'tenant_'." },
                    ],
                  },
                  {
                    sig: "adapter.createTenantDatabase(tenant)",
                    returns: "Promise<void>",
                    desc: "Pings the tenant database to lazily create it. MongoDB creates databases on first write.",
                    params: [{ name: "tenant", type: "Tenant", desc: "Tenant object from tenant-core." }],
                  },
                  {
                    sig: "adapter.deleteTenantDatabase(tenant)",
                    returns: "Promise<void>",
                    desc: "Drops the entire tenant database. Irreversible.",
                    params: [{ name: "tenant", type: "Tenant", desc: "Tenant to delete." }],
                  },
                  {
                    sig: "adapter.switchTenant(tenant)",
                    returns: "Promise<Db>",
                    desc: "Returns the MongoDB Db object for the given tenant.",
                    params: [{ name: "tenant", type: "Tenant", desc: "Tenant to switch to." }],
                  },
                  {
                    sig: "adapter.seedTenant(tenant, seedFn)",
                    returns: "Promise<void>",
                    desc: "Runs a seeding function against the tenant's database.",
                    params: [
                      { name: "tenant", type: "Tenant", desc: "Target tenant." },
                      { name: "seedFn", type: "(db: Db) => Promise<void>", desc: "Your seed logic." },
                    ],
                  },
                ].map((fn) => (
                  <div key={fn.sig} className="rounded-lg border border-gray-200 overflow-hidden">
                    <div className="flex items-center justify-between bg-gray-50 px-4 py-3 border-b border-gray-200">
                      <code className="text-sm font-semibold text-gray-900">{fn.sig}</code>
                      <span className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded font-mono">
                        → {fn.returns}
                      </span>
                    </div>
                    <div className="px-4 py-3">
                      <p className="text-sm text-gray-700 mb-3">{fn.desc}</p>
                      <div className="space-y-1.5">
                        {fn.params.map((p) => (
                          <div key={p.name} className="flex gap-3 text-xs">
                            <code className="text-blue-600 shrink-0 w-48">{p.name}</code>
                            <code className="text-gray-400 shrink-0 w-32">{p.type}</code>
                            <span className="text-gray-600">{p.desc}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Examples */}
              <SectionHeading id="mongodb-examples" level={3} icon={<Terminal className="w-5 h-5 text-gray-500" />}>
                Code Examples
              </SectionHeading>

              <h4 className="font-semibold text-gray-800 mb-2 mt-4">Basic Setup with Express</h4>
              <p className="text-sm text-gray-600 mb-3">
                Here is a complete example of how to wire everything together in an Express app. We use the Prisma storage adapter for the Master List (Control Plane) and this MongoDB adapter for the actual user data.
              </p>
              <CodeSnippet code={`import { MongoClient } from 'mongodb';
import express from 'express';
import { TenantManager } from '@node-tenant/tenant-core';
import { tenantMiddleware, subdomainResolver } from '@node-tenant/tenant-express';
import { createMongoDBDatabaseAdapter } from '@node-tenant/tenant-mongodb';
import { createPrismaStorage } from '@node-tenant/tenant-storage-prisma';
import { PrismaClient } from '@prisma/client';

// 1. Connect to your MongoDB server
const mongoClient = new MongoClient(process.env.MONGODB_URI!);
await mongoClient.connect();

// 2. Setup the Data Plane (Where user data goes)
const dbAdapter = createMongoDBDatabaseAdapter({
  client: mongoClient,
  // If a customer's slug is "acme", their database will be named "tenant_acme"
  dbPrefix: 'tenant_',   
});

// 3. Setup the Control Plane (Where the master customer list is saved)
const prisma = new PrismaClient();
const storage = createPrismaStorage(prisma);

// 4. Combine them in the Manager
const manager = new TenantManager({ storage, databaseAdapter: dbAdapter });

const app = express();
app.use(express.json());

// 5. Secure all routes
app.use(tenantMiddleware({ manager, resolver: subdomainResolver() }));

// 6. Access the secure database in your routes!
app.get('/api/orders', async (req, res) => {
  // It securely fetches the "tenant_acme" database for us
  const db = await dbAdapter.switchTenant((req as any).tenant);
  
  // Notice we don't need a "WHERE tenantId = ..." filter! 
  // It's impossible to see another customer's orders because we are in a totally different database.
  const orders = await db.collection('orders').find({}).toArray();
  res.json(orders);
});

app.listen(3000);`} />
              <h4 className="font-semibold text-gray-800 mb-2 mt-6">Provisioning a New Tenant</h4>
              <CodeSnippet code={`// When a new customer signs up — provision their MongoDB database
async function provisionTenant(slug: string, name: string) {
  // 1. Create tenant record in the control-plane
  const tenant = await manager.createTenant({ slug, name });

  // 2. Create their isolated MongoDB database
  await dbAdapter.createTenantDatabase(tenant);

  // 3. Run seed data
  await dbAdapter.seedTenant(tenant, async (db) => {
    await db.collection('settings').insertOne({
      tenantId: tenant.id,
      plan: 'free',
      createdAt: new Date(),
    });
    await db.collection('users').createIndex({ email: 1 }, { unique: true });
  });

  console.log('Tenant provisioned:', slug);
}

await provisionTenant('acme', 'Acme Corp');`} />

              <h4 className="font-semibold text-gray-800 mb-2 mt-6">Deleting a Tenant</h4>
              <CodeSnippet code={`// Permanently remove a tenant and ALL their data
async function offboardTenant(slug: string) {
  const tenant = await manager.getTenantBySlug(slug);

  // Drop the entire MongoDB database
  await dbAdapter.deleteTenantDatabase(tenant);

  // Remove from control-plane
  await manager.deleteTenant(tenant.id);

  console.log('Tenant removed:', slug);
}`} />

              <Alert type="warning">
                <code>deleteTenantDatabase</code> calls MongoDB's{" "}
                <code>dropDatabase()</code> — this is <strong>irreversible</strong>.
                Always take a backup before offboarding a tenant.
              </Alert>
            </section>

            <hr className="my-10 border-gray-100" />

            {/* ══════════════════════════════════════════════════════════════════
            tenant-mongoose
        ═══════════════════════════════════════════════════════════════════ */}
            <section id="tenant-mongoose">
              <div className="flex items-center gap-3 mb-6">
                <div className="w-10 h-10 rounded-lg bg-green-600 flex items-center justify-center">
                  <Layers className="w-5 h-5 text-white" />
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-widest text-green-400 mb-0.5">Package</p>
                  <h2 className="text-2xl font-bold text-gray-900">tenant-mongoose</h2>
                </div>
              </div>

              <p className="text-gray-700 mb-5 leading-relaxed">
                <code>@node-tenant/tenant-mongoose</code> is a{" "}
                <strong>query-routing layer</strong> for Mongoose. Rather than managing
                lifecycle operations, it reads the <em>current tenant context</em> from{" "}
                <code>TenantContextManager</code> and routes every Mongoose model
                operation to the correct tenant database — automatically.
              </p>

              {/* Install */}
              <SectionHeading id="mongoose-install" level={3} icon={<Terminal className="w-5 h-5 text-gray-500" />}>
                Installation
              </SectionHeading>

              <div className="flex border-b border-gray-200 mb-0 bg-gray-50 px-1 pt-1 rounded-t-lg gap-1">
                {(["npm", "pnpm", "yarn"] as const).map((pm) => (
                  <button
                    key={pm}
                    onClick={() => setPkgMgr(pm)}
                    className={`px-4 py-2 text-sm font-medium rounded-t-md transition-all ${pkgMgr === pm
                        ? "bg-white shadow-sm text-[#087ea4] border-b-2 border-[#087ea4]"
                        : "text-gray-500 hover:text-gray-800"
                      }`}
                  >
                    {pm}
                  </button>
                ))}
              </div>
              <CodeSnippet
                code={`${installCmd("@node-tenant/tenant-core")}
${installCmd("@node-tenant/tenant-mongoose")}
${installCmd("mongoose")}  # peer dependency`}
              />

              {/* How it works */}
              <SectionHeading id="mongoose-how" level={3} icon={<Cpu className="w-5 h-5 text-gray-500" />}>
                How It Works
              </SectionHeading>

              <p className="text-gray-700 mb-4 leading-relaxed">
                <strong>How does it actually work?</strong> The beauty of Mongoose is that you define your schemas (like <code>User</code> or <code>Product</code>) once, and you can re-use them across multiple databases. When a customer visits your app, this package takes your pre-defined Mongoose models and binds them exclusively to that customer's database on the fly.
              </p>

              <div className="bg-blue-50 border-l-4 border-blue-500 p-4 mb-4">
                <h4 className="font-bold text-blue-800 mb-1">Real-world Analogy</h4>
                <p className="text-sm text-blue-900">
                  Imagine you have a cookie cutter (your Mongoose Schema). You have 10 different bowls of dough belonging to 10 different customers (the databases). <code>tenant-mongoose</code> simply grabs the correct bowl of dough for the current customer before pressing the cookie cutter down!
                </p>
              </div>

              <CodeSnippet
                code={`// Step 1: User visits "acme.myapp.com"
//       │
//       ▼
// Step 2: TenantMiddleware sees "acme", sets the Global Context
//       │
//       ▼
// Step 3: You call useTenantModel('User', UserSchema) in your route
//       │
//       ├─► It asks the Context for the active customer ("acme")
//       │
//       ├─► It asks the Connection Pool for the "acme" connection
//       │
//       └─► Step 4: It returns a standard Mongoose Model permanently locked to "tenant_acme"!`}
              />

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 my-6">
                {[
                  { icon: <Layers className="w-5 h-5 text-green-500" />, title: "Schema + validation", desc: "Full Mongoose schema power — types, validators, virtuals, and middleware hooks." },
                  { icon: <Zap className="w-5 h-5 text-yellow-500" />, title: "Connection pooling", desc: "Connections are cached per tenant slug — no overhead on repeated requests." },
                  { icon: <RefreshCw className="w-5 h-5 text-blue-500" />, title: "Context-aware", desc: "Automatically reads the current tenant from TenantContextManager — no manual wiring." },
                ].map((f) => (
                  <div key={f.title} className="rounded-lg border border-gray-200 p-4 bg-gray-50">
                    <div className="mb-2">{f.icon}</div>
                    <p className="font-semibold text-sm text-gray-800 mb-1">{f.title}</p>
                    <p className="text-xs text-gray-600">{f.desc}</p>
                  </div>
                ))}
              </div>

              {/* API Reference */}
              <SectionHeading id="mongoose-api" level={3} icon={<Code className="w-5 h-5 text-gray-500" />}>
                API Reference
              </SectionHeading>

              <div className="space-y-4 mb-6">
                {[
                  {
                    sig: "createConnectionPool(baseUri, dbPrefix?)",
                    returns: "ConnectionFactory",
                    desc: "Creates a memoized connection factory. Pass the returned function to useTenantConnection or useTenantModel.",
                    params: [
                      { name: "baseUri", type: "string", desc: "MongoDB connection string without database name. e.g. mongodb://localhost:27017" },
                      { name: "dbPrefix", type: "string?", desc: "Database name prefix. Default: 'tenant_'." },
                    ],
                  },
                  {
                    sig: "useTenantConnection(factory)",
                    returns: "Connection",
                    desc: "Reads the current tenant context and returns the Mongoose Connection for that tenant. Throws if called outside a tenant context.",
                    params: [
                      { name: "factory", type: "ConnectionFactory", desc: "The factory returned by createConnectionPool." },
                    ],
                  },
                  {
                    sig: "useTenantModel<T>(name, schema, factory)",
                    returns: "Model<T>",
                    desc: "Returns a tenant-scoped Mongoose Model. Re-uses a registered model if it already exists on the connection.",
                    params: [
                      { name: "name", type: "string", desc: "Model name e.g. 'User'." },
                      { name: "schema", type: "Schema<T>", desc: "Mongoose schema definition." },
                      { name: "factory", type: "ConnectionFactory", desc: "The factory returned by createConnectionPool." },
                    ],
                  },
                ].map((fn) => (
                  <div key={fn.sig} className="rounded-lg border border-gray-200 overflow-hidden">
                    <div className="flex items-center justify-between bg-gray-50 px-4 py-3 border-b border-gray-200">
                      <code className="text-sm font-semibold text-gray-900">{fn.sig}</code>
                      <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded font-mono">
                        → {fn.returns}
                      </span>
                    </div>
                    <div className="px-4 py-3">
                      <p className="text-sm text-gray-700 mb-3">{fn.desc}</p>
                      <div className="space-y-1.5">
                        {fn.params.map((p) => (
                          <div key={p.name} className="flex gap-3 text-xs">
                            <code className="text-green-600 shrink-0 w-48">{p.name}</code>
                            <code className="text-gray-400 shrink-0 w-32">{p.type}</code>
                            <span className="text-gray-600">{p.desc}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Examples */}
              <SectionHeading id="mongoose-examples" level={3} icon={<Terminal className="w-5 h-5 text-gray-500" />}>
                Code Examples
              </SectionHeading>

              <h4 className="font-semibold text-gray-800 mb-2 mt-4">Define Schemas (shared, tenant-agnostic)</h4>
              <CodeSnippet code={`// schemas/User.ts
import { Schema } from 'mongoose';

// 1. Define the shape of your data
export interface IUser {
  name: string;
  email: string;
  role: 'admin' | 'member';
  createdAt: Date;
}

// 2. Create the raw Mongoose Schema
// Notice we DO NOT call mongoose.model() here!
export const UserSchema = new Schema<IUser>({
  name:      { type: String, required: true },
  email:     { type: String, required: true, unique: true },
  role:      { type: String, enum: ['admin', 'member'], default: 'member' },
  createdAt: { type: Date, default: Date.now },
});

// All your normal Mongoose hooks, virtuals, and methods work perfectly
UserSchema.pre('save', function (next) {
  this.email = this.email.toLowerCase();
  next();
});`} />

              <h4 className="font-semibold text-gray-800 mb-2 mt-6">Setup & Route Handler with Express</h4>
              <p className="text-sm text-gray-600 mb-3">
                Here is a full example of using the Models securely inside your API routes.
              </p>
              <CodeSnippet code={`import express from 'express';
import { TenantManager } from '@node-tenant/tenant-core';
import { tenantMiddleware, subdomainResolver } from '@node-tenant/tenant-express';
import { createConnectionPool, useTenantModel } from '@node-tenant/tenant-mongoose';
import { UserSchema, IUser } from './schemas/User';

// 1. Create a Connection Pool
// This is like a factory that produces database connections when needed.
const getConnection = createConnectionPool(
  process.env.MONGODB_URI!,  
  'tenant_' // e.g. tenant_acme
);

const app = express();
app.use(express.json());

// 2. Secure your app with the middleware
app.use(tenantMiddleware({ manager, resolver: subdomainResolver() }));

// 3. Write your routes
app.get('/api/users', async (req, res) => {
  // Magic! This automatically gives you the 'User' model for the active customer
  const User = useTenantModel<IUser>('User', UserSchema, getConnection);
  
  // It only fetches users from their database
  const users = await User.find({ role: 'member' });
  res.json(users);
});

app.post('/api/users', async (req, res) => {
  const User = useTenantModel<IUser>('User', UserSchema, getConnection);
  const user = new User(req.body);
  
  // Mongoose pre-save hooks will run normally!
  await user.save(); 
  res.status(201).json(user);
});

app.listen(3000);`} />

              <h4 className="font-semibold text-gray-800 mb-2 mt-6">Using useTenantConnection directly</h4>
              <p className="text-sm text-gray-600 mb-3">
                If you need to use multiple models at once, it's faster to grab the connection directly and bind your models to it.
              </p>
              <CodeSnippet code={`import { useTenantConnection } from '@node-tenant/tenant-mongoose';

// Grab the raw Mongoose Connection for the active customer
const conn = useTenantConnection(getConnection);

// Bind multiple schemas at once
const User    = conn.model<IUser>('User', UserSchema);
const Product = conn.model<IProduct>('Product', ProductSchema);
const Order   = conn.model<IOrder>('Order', OrderSchema);

// Now use them normally!
const users    = await User.find();
const products = await Product.find({ inStock: true });`} />
              <Alert type="tip">
                Define your schemas once (outside of any request handler) and reuse
                them across tenants. The schema objects themselves are stateless —
                only the <code>Connection</code> carries tenant identity.
              </Alert>
            </section>

            <hr className="my-10 border-gray-100" />

            {/* ── MULTI-TENANT STRATEGIES ──────────────────────────────────────── */}
            <section id="strategies">
              <SectionHeading
                id="strategies"
                icon={<GitBranch className="text-[#087ea4] w-6 h-6" />}
              >
                Multi-Tenant Strategies
              </SectionHeading>

              <p className="text-gray-700 mb-5">
                Understanding when to use which package is critical for your data isolation strategy:
              </p>
              <ul className="list-disc list-inside text-gray-700 mb-5 space-y-2">
                <li>
                  <strong>Strategy 1: Database-per-Tenant</strong> (Dedicated Isolation).
                  If you need maximum isolation, use the <code>@node-tenant/tenant-mongodb</code> or <code>@node-tenant/tenant-mongoose</code> packages described on this page. They dynamically provision and switch databases per tenant.
                </li>
                <li>
                  <strong>Strategy 2: Shared Database (`tenantId`)</strong> (Logical Isolation).
                  If you want all tenants to share the same database, you do <strong>not</strong> need the adapters on this page. Instead, use the raw MongoDB driver alongside the <Link href="/docs/tenant-storage-mongodb" className="text-[#087ea4] hover:underline font-semibold">@node-tenant/tenant-storage-mongodb</Link> package, manually filtering queries by a <code>tenantId</code> field.
                </li>
              </ul>

              <div className="space-y-3 mb-6">
                {[
                  {
                    strategy: "Database per Tenant ✓ (tenant-mongodb packages)",
                    isolation: "Maximum",
                    performance: "High",
                    complexity: "Medium",
                    bestFor: "Enterprise / regulated industries (HIPAA, GDPR)",
                    highlight: true,
                  },
                  {
                    strategy: "Shared Collection (tenantId field)",
                    isolation: "Low",
                    performance: "Highest",
                    complexity: "Lowest",
                    bestFor: "High-scale apps where isolation is less critical",
                    highlight: false,
                  },
                ].map((row) => (
                  <div
                    key={row.strategy}
                    className={`rounded-lg border p-4 ${row.highlight
                        ? "border-[#087ea4] bg-blue-50"
                        : "border-gray-200 bg-gray-50"
                      }`}
                  >
                    <div className="flex items-start justify-between flex-wrap gap-2">
                      <p className={`font-semibold text-sm ${row.highlight ? "text-[#087ea4]" : "text-gray-800"}`}>
                        {row.strategy}
                      </p>
                      <div className="flex gap-2 flex-wrap">
                        {[
                          { label: "Isolation", val: row.isolation },
                          { label: "Performance", val: row.performance },
                          { label: "Complexity", val: row.complexity },
                        ].map((b) => (
                          <span key={b.label} className="text-xs bg-white border border-gray-200 rounded px-2 py-0.5 text-gray-600">
                            {b.label}: <strong>{b.val}</strong>
                          </span>
                        ))}
                      </div>
                    </div>
                    <p className="text-xs text-gray-600 mt-1">Best for: {row.bestFor}</p>
                  </div>
                ))}
              </div>

              <h4 className="font-semibold text-gray-800 mb-2 mt-8">Strategy 1: Database-per-Tenant (Using Adapters)</h4>
              <p className="text-gray-700 mb-4 text-sm">Use <code>createMongoDBDatabaseAdapter</code> to automatically provision and switch to separate databases. This guarantees your customers can never see each other's data, even if you make a mistake in your code!</p>
              <CodeSnippet code={`import { createMongoDBDatabaseAdapter } from '@node-tenant/tenant-mongodb';

const dbAdapter = createMongoDBDatabaseAdapter({ client: mongoClient });
const manager = new TenantManager({ storage, databaseAdapter: dbAdapter });

app.get('/api/orders', async (req, res) => {
  // It securely switches to tenant_acme, tenant_globex, etc. for you
  const db = await dbAdapter.switchTenant((req as any).tenant);
  const orders = await db.collection('orders').find({}).toArray();
  res.json(orders);
});`} />
              <h4 className="font-semibold text-gray-800 mb-2 mt-8">Strategy 2: Shared Database (tenantId)</h4>
              <p className="text-gray-700 mb-4 text-sm">Omit the database adapter entirely. You just use one giant database and you are responsible for always adding <code>{`{ tenantId: ... }`}</code> to your queries.</p>
              <CodeSnippet code={`// No database adapter provided here!
const manager = new TenantManager({ storage }); 

app.get('/api/orders', async (req, res) => {
  const activeCustomer = (req as any).tenant;
  
  // DANGER: You MUST remember to include tenantId here, otherwise 
  // you will return everyone's orders to this customer!
  const orders = await masterDb.collection('orders').find({ tenantId: activeCustomer.id }).toArray();
  res.json(orders);
});

app.post('/api/orders', async (req, res) => {
  const activeCustomer = (req as any).tenant;
  // Always attach tenantId when saving new data
  await masterDb.collection('orders').insertOne({ ...req.body, tenantId: activeCustomer.id });
  res.status(201).send();
});`} />
            </section>

            <hr className="my-10 border-gray-100" />

            {/* ── DECISION GUIDE ───────────────────────────────────────────────── */}
            <section id="decision">
              <SectionHeading
                id="decision"
                icon={<Lightbulb className="text-[#087ea4] w-6 h-6" />}
              >
                Which One Should I Use?
              </SectionHeading>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-6">
                <div className="rounded-xl border-2 border-blue-300 bg-blue-50 p-5">
                  <p className="font-bold text-blue-800 mb-3 flex items-center gap-2">
                    <Database className="w-4 h-4" /> Use tenant-mongodb if…
                  </p>
                  <ul className="space-y-2 text-sm text-gray-700">
                    <li className="flex items-start gap-2"><ArrowRight className="w-3 h-3 mt-1 shrink-0 text-blue-500" />You are <strong>not using Mongoose</strong> — raw driver only</li>
                    <li className="flex items-start gap-2"><ArrowRight className="w-3 h-3 mt-1 shrink-0 text-blue-500" />You need full <strong>tenant lifecycle</strong> management (create, delete, migrate)</li>
                    <li className="flex items-start gap-2"><ArrowRight className="w-3 h-3 mt-1 shrink-0 text-blue-500" />You write complex <strong>aggregation pipelines</strong></li>
                    <li className="flex items-start gap-2"><ArrowRight className="w-3 h-3 mt-1 shrink-0 text-blue-500" />You need <strong>fine-grained control</strong> over indexes and collections</li>
                    <li className="flex items-start gap-2"><ArrowRight className="w-3 h-3 mt-1 shrink-0 text-blue-500" />You're integrating with a <strong>non-Mongoose migration tool</strong></li>
                  </ul>
                </div>
                <div className="rounded-xl border-2 border-green-300 bg-green-50 p-5">
                  <p className="font-bold text-green-800 mb-3 flex items-center gap-2">
                    <Layers className="w-4 h-4" /> Use tenant-mongoose if…
                  </p>
                  <ul className="space-y-2 text-sm text-gray-700">
                    <li className="flex items-start gap-2"><ArrowRight className="w-3 h-3 mt-1 shrink-0 text-green-500" />Your app <strong>already uses Mongoose</strong></li>
                    <li className="flex items-start gap-2"><ArrowRight className="w-3 h-3 mt-1 shrink-0 text-green-500" />You want <strong>Schema validation</strong> and typed models</li>
                    <li className="flex items-start gap-2"><ArrowRight className="w-3 h-3 mt-1 shrink-0 text-green-500" />You rely on <strong>pre/post hooks</strong>, virtuals, or <code>populate()</code></li>
                    <li className="flex items-start gap-2"><ArrowRight className="w-3 h-3 mt-1 shrink-0 text-green-500" />You want <strong>zero boilerplate</strong> for per-request tenant routing</li>
                    <li className="flex items-start gap-2"><ArrowRight className="w-3 h-3 mt-1 shrink-0 text-green-500" />You're building a <strong>standard CRUD API</strong> without complex pipelines</li>
                  </ul>
                </div>
              </div>
            </section>

            <hr className="my-10 border-gray-100" />

            {/* ── USING BOTH TOGETHER ──────────────────────────────────────────── */}
            <section id="combined">
              <SectionHeading
                id="combined"
                icon={<Zap className="text-[#087ea4] w-6 h-6" />}
              >
                Using Both Together
              </SectionHeading>

              <p className="text-gray-700 mb-4 leading-relaxed">
                The most production-ready setup uses <strong>both packages together</strong>:{" "}
                <code>tenant-mongodb</code> handles the{" "}
                <em>tenant lifecycle</em> (provisioning, deletion, seeding) while{" "}
                <code>tenant-mongoose</code> handles <em>per-request query routing</em>{" "}
                through Mongoose models.
              </p>

              <CodeSnippet code={`import { MongoClient } from 'mongodb';
import { TenantManager } from '@node-tenant/tenant-core';
import { createMongoDBDatabaseAdapter } from '@node-tenant/tenant-mongodb';
import {
  createConnectionPool,
  useTenantModel,
} from '@node-tenant/tenant-mongoose';

const mongoClient = new MongoClient(process.env.MONGODB_URI!);
await mongoClient.connect();

// tenant-mongodb handles lifecycle
const dbAdapter = createMongoDBDatabaseAdapter({ client: mongoClient });

// tenant-mongoose handles per-request query routing
const getConnection = createConnectionPool(process.env.MONGODB_URI!);

// --- TENANT PROVISIONING (use tenant-mongodb) ---
async function onNewCustomer(slug: string) {
  const tenant = await manager.createTenant({ slug });
  await dbAdapter.createTenantDatabase(tenant);  // ← tenant-mongodb
  await dbAdapter.seedTenant(tenant, async (db) => {
    await db.collection('settings').insertOne({ plan: 'free' });
  });
}

// --- PER-REQUEST QUERY (use tenant-mongoose) ---
app.get('/api/products', async (req, res) => {
  const Product = useTenantModel('Product', ProductSchema, getConnection); // ← tenant-mongoose
  const products = await Product.find({ active: true });
  res.json(products);
});`} />

              <Alert type="tip">
                This is the <strong>recommended architecture</strong> for production
                Mongoose apps. Use <code>tenant-mongodb</code> in your admin / DevOps
                scripts and use <code>tenant-mongoose</code> inside your request
                handlers and service layer.
              </Alert>

              {/* Bottom nav */}
              <div className="mt-12 pt-6 border-t border-gray-200 flex items-center justify-between flex-wrap gap-4">
                <Link
                  href="/docs"
                  className="flex items-center gap-2 text-sm text-gray-500 hover:text-[#087ea4] transition-colors"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Back to Docs
                </Link>
                <div className="flex items-center gap-2 text-xs text-gray-400">
                  <span>Packages:</span>
                  <code className="text-blue-600">@node-tenant/tenant-mongodb</code>
                  <span>&</span>
                  <code className="text-green-600">@node-tenant/tenant-mongoose</code>
                </div>
              </div>
            </section>
          </main>
        </div>
      </div>
      <footer className="border-t border-gray-200 bg-gray-50 py-8">
        <div className="mx-auto max-w-7xl px-6 text-center text-sm text-gray-500">
          <p>© 2026 @node-tenant. Built under MIT License.</p>
        </div>
      </footer>
    </div>
  );
}
