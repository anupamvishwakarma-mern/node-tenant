"use client";
/* eslint-disable react/no-unescaped-entities */

import React, { useState } from "react";
import Link from "next/link";
import {
  Database,
  Copy,
  Check,
  ChevronRight,
  AlertCircle,
  Info,
  Lightbulb,
  Box,
  Cpu,
  RefreshCw,
  Home,
  BookOpen,
  FolderTree,
  Server,
  Settings,
  Shield,
  CheckCircle,
  HelpCircle,
  ListTodo,
  Terminal
} from "lucide-react";
import Image from "next/image";

// ─── Reusable Code Snippet with copy button ───────────────────────────────────
const CodeSnippet: React.FC<{ code: string; lang?: string }> = ({
  code,
  lang,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const highlightCode = (raw: string) =>
    raw.split("\n").map((line, idx) => {
      if (line.trim().startsWith("//") || line.trim().startsWith("--") || line.trim().startsWith("#")) {
        return (
          <span key={idx} className="text-gray-400 italic">
            {line}
            {"\n"}
          </span>
        );
      }
      const keywords = [
        "import", "from", "const", "let", "await", "async", "function", "export",
        "class", "new", "return", "type", "interface", "extends", "true", "false",
        "default", "switch", "case", "if", "else", "try", "catch", "throw",
        "SELECT", "CREATE", "DROP", "SCHEMA", "DATABASE", "SET", "search_path", "IF", "EXISTS"
      ];
      const parts = line.split(/(\s+|=|\{|\}|\(|\)|\.|\;|\,|\<|\>)/);
      const highlighted = parts.map((part, pIdx) => {
        if (keywords.includes(part))
          return <span key={pIdx} className="text-pink-600 font-medium">{part}</span>;
        if ((part.startsWith('"') && part.endsWith('"')) ||
          (part.startsWith("'") && part.endsWith("'")) ||
          (part.startsWith("\`") && part.endsWith("\`")))
          return <span key={pIdx} className="text-green-600">{part}</span>;
        if (/^\d+$/.test(part))
          return <span key={pIdx} className="text-orange-500">{part}</span>;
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
    <div className="relative group my-4 rounded-lg overflow-hidden bg-gray-50 border border-gray-200">
      <div className="flex items-center justify-between px-4 py-2 bg-gray-100 border-b border-gray-200">
        <span className="text-xs font-mono text-gray-500">{lang || "typescript"}</span>
        <button
          onClick={handleCopy}
          className="p-1.5 rounded bg-white border border-gray-200 text-gray-500 hover:text-gray-900 hover:bg-gray-50 transition-colors"
          title="Copy code"
        >
          {copied ? (
            <Check className="w-3.5 h-3.5 text-green-600" />
          ) : (
            <Copy className="w-3.5 h-3.5" />
          )}
        </button>
      </div>
      <pre className="p-4 overflow-x-auto text-sm font-mono text-gray-800 leading-relaxed">
        <code>{lang === 'markdown' || lang === 'mermaid' || lang === 'text' || lang === 'bash' || lang === 'sql' ? code : highlightCode(code)}</code>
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
      cls: "bg-blue-50 border-blue-200 text-blue-900",
      iconCls: "text-blue-600",
      Icon: Info,
      label: "Note",
    },
    tip: {
      cls: "bg-green-50 border-green-200 text-green-900",
      iconCls: "text-green-600",
      Icon: Lightbulb,
      label: "Tip",
    },
    warning: {
      cls: "bg-yellow-50 border-yellow-200 text-yellow-900",
      iconCls: "text-yellow-600",
      Icon: AlertCircle,
      label: "Warning",
    },
  };
  const { cls, iconCls, Icon, label } = map[type];
  return (
    <div className={`flex gap-3 p-4 rounded-xl border ${cls} my-6`}>
      <Icon className={`w-5 h-5 shrink-0 mt-0.5 ${iconCls}`} />
      <div className="text-sm leading-relaxed">
        <strong className="font-semibold">{label}: </strong>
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
  const size = level === 2 ? "text-2xl font-bold mb-5 mt-12" : "text-lg font-semibold mt-8 mb-4";
  return (
    <Tag id={id} className={`${size} flex items-center gap-2.5 scroll-mt-24 text-gray-900`}>
      {icon}
      {children}
    </Tag>
  );
};

// ─── TOC sidebar items ─────────────────────────────────────────────────────────
const toc = [
  { id: "1-introduction", label: "1. Introduction" },
  { id: "2-prerequisites", label: "2. Prerequisites" },
  { id: "3-project-structure", label: "3. Project Structure" },
  { id: "4-creating-a-new-tenant", label: "4. Creating a New Tenant" },
  { id: "5-database-setup", label: "5. Database Setup" },
  { id: "6-environment-variables", label: "6. Environment Variables" },
  { id: "7-running-locally", label: "7. Running Locally" },
  { id: "8-deployment-guide", label: "8. Deployment Guide" },
  { id: "9-dns-configuration", label: "9. DNS Configuration" },
  { id: "10-verifying-the-deployment", label: "10. Verifying Deployment" },
  { id: "11-common-problems", label: "11. Common Problems" },
  { id: "12-best-practices", label: "12. Best Practices" },
  { id: "13-internal-workflow", label: "13. Internal Workflow" },
  { id: "14-faqs", label: "14. FAQs" },
  { id: "15-deployment-checklist", label: "15. Deployment Checklist" },
];

export default function TenantPostgresDocumentation() {
  const [pkgMgr, setPkgMgr] = useState<"npm" | "pnpm" | "yarn">("npm");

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
          </div>
        </div>
      </header>

      <div className="flex flex-1 max-w-7xl mx-auto w-full">
        {/* ── Left TOC sidebar ─────────────────────────────────────────────── */}
        <aside className="docs-sidebar hidden lg:block w-64 shrink-0 px-5 py-8 sticky top-16 max-h-[calc(100vh-4rem)] overflow-y-auto">
          <p className="text-xs font-semibold uppercase tracking-widest text-gray-400 mb-4">
            Contents
          </p>
          <nav className="space-y-1.5">
            {toc.map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                className="flex items-center gap-1 text-sm py-1 rounded transition-colors text-gray-600 hover:text-[#087ea4] font-medium"
              >
                {item.label}
              </a>
            ))}
          </nav>
        </aside>

        {/* ── Main content ─────────────────────────────────────────────────── */}
        <main className="flex-1 px-6 py-8 min-w-0 max-w-4xl">
          {/* Breadcrumb */}
          <nav className="flex items-center gap-2 text-sm text-gray-400 mb-6">
            <Link href="/docs" className="hover:text-[#087ea4] transition-colors">Docs</Link>
            <ChevronRight className="w-3 h-3" />
            <span className="text-gray-700 font-medium">tenant-postgres</span>
          </nav>

          {/* Page hero */}
          <div className="flex items-start gap-4 mb-10 pb-10 border-b border-gray-100">
            <div className="w-14 h-14 rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-center shrink-0">
              <Database className="w-7 h-7 text-blue-600" />
            </div>
            <div>
              <h1 className="text-4xl font-extrabold text-gray-900 mb-3 tracking-tight">
                tenant-postgres Documentation
              </h1>
              <p className="text-lg text-gray-600 leading-relaxed">
                Complete, production-ready guide for the <code>@node-tenant/tenant-postgres</code> package.
              </p>
            </div>
          </div>

          {/* 1. Introduction */}
          <section id="1-introduction">
            <SectionHeading id="1-introduction" icon={<BookOpen className="text-[#087ea4] w-6 h-6" />}>
              1. Introduction
            </SectionHeading>
            <p className="text-gray-700 mb-4 leading-relaxed">
              <strong>What is `tenant-postgres`?</strong><br/>
              It is a powerful database adapter for the <code>@node-tenant</code> ecosystem designed exclusively for PostgreSQL. It uses the official <code>pg</code> package to manage the creation, deletion, migration, and connection pooling for tenant databases/schemas.
            </p>
            <p className="text-gray-700 mb-4 leading-relaxed">
              <strong>What problem it solves:</strong><br/>
              Managing physical tenant boundaries in PostgreSQL is complex. You have to create users, schemas or databases, run migrations per tenant, and safely route queries during HTTP requests without leaking data. <code>tenant-postgres</code> standardizes this entire lifecycle using robust SQL implementations.
            </p>
            
            <Alert type="tip">
              <strong>Actual Isolation Strategy Implemented:</strong> Unlike many generic wrappers, <code>tenant-postgres</code> natively supports <strong>both</strong> Schema-per-tenant (<code>strategy: 'schema'</code>) AND Database-per-tenant (<code>strategy: 'database'</code>). It dynamically executes different PostgreSQL logic depending on the configuration of the active tenant.
            </Alert>

            <ul className="list-disc pl-6 space-y-2 text-gray-700 mb-6 mt-4">
              <li><strong>Schema Strategy (<code>'schema'</code>):</strong> Creates a PostgreSQL schema named after the tenant slug (<code>CREATE SCHEMA "&lt;slug&gt;"</code>) in a shared database. It switches contexts by executing <code>SET search_path TO "&lt;slug&gt;"</code>.</li>
              <li><strong>Database Strategy (<code>'database'</code>):</strong> Creates an entirely separate physical database (<code>CREATE DATABASE "tenant_&lt;slug&gt;" TEMPLATE template1</code>). It switches contexts by pulling a dedicated connection from a custom pool factory.</li>
            </ul>

            <div className="bg-gray-50 border-l-4 border-[#087ea4] p-4 my-6 rounded-r-lg">
              <h4 className="font-bold text-gray-900 mb-2">Real-world Analogy</h4>
              <p className="text-sm text-gray-700">
                Think of PostgreSQL as an office building. <br/>
                If a tenant is on the <strong>Schema Strategy</strong>, they are given a private, locked filing cabinet (Schema) inside the shared main lobby (Admin Database). When they ask for files, you hand them a generic lobby key but restrict their view to their cabinet (<code>SET search_path</code>).<br/>
                If they are on the <strong>Database Strategy</strong>, they are given a completely separate, standalone building across the street (Tenant Database). You have to keep a totally different set of keys (Tenant Connection Pool) just to enter their building.
              </p>
            </div>
            
            <Alert type="warning">
              <strong>Responsibilities:</strong> <code>tenant-postgres</code> <strong>natively provides</strong> database/schema creation, dropping, `.sql` file migration execution, and connection switching. <strong>The consuming application must implement</strong> tenant HTTP resolution (e.g., parsing subdomains), initializing the <code>pg</code> connection pools, and providing the SQL migration files.
            </Alert>
          </section>

          {/* 2. Prerequisites */}
          <section id="2-prerequisites">
            <SectionHeading id="2-prerequisites" icon={<CheckCircle className="text-[#087ea4] w-6 h-6" />}>
              2. Prerequisites
            </SectionHeading>
            <p className="text-gray-700 mb-4">Before using <code>tenant-postgres</code>, your environment must meet the following requirements:</p>
            <ul className="list-disc pl-6 space-y-2 text-gray-700 mb-6">
              <li><strong>Node.js:</strong> Version 16.x or higher.</li>
              <li><strong>Package Manager:</strong> npm, pnpm, or yarn.</li>
              <li><strong>PostgreSQL:</strong> A running PostgreSQL server. No special extensions are strictly required by the adapter itself.</li>
              <li><strong>pg (node-postgres):</strong> Version <code>&gt;= 8.0.0</code> is required as a peer dependency.</li>
              <li><strong>Database Permissions:</strong> If using the <code>'database'</code> strategy, the database user connecting to the admin pool MUST have <code>CREATEDB</code> privileges. If using <code>'schema'</code>, the user must have <code>CREATE</code> privileges on the shared database.</li>
              <li><strong>@node-tenant/tenant-core:</strong> Required for the <code>Tenant</code> and <code>DatabaseAdapter</code> interface definitions.</li>
            </ul>
          </section>

          {/* 3. Project Structure */}
          <section id="3-project-structure">
            <SectionHeading id="3-project-structure" icon={<FolderTree className="text-[#087ea4] w-6 h-6" />}>
              3. Project Structure
            </SectionHeading>
            <p className="text-gray-700 mb-4">The internal structure of the <code>tenant-postgres</code> package is highly focused:</p>
            <div className="bg-gray-900 text-gray-300 p-4 rounded-lg font-mono text-sm mb-6">
              <div>packages/tenant-postgres/</div>
              <div className="ml-4">├── src/</div>
              <div className="ml-8 text-blue-400">└── index.ts <span className="text-gray-500 italic">// Core logic (createPostgresDatabaseAdapter)</span></div>
              <div className="ml-4">├── package.json <span className="text-gray-500 italic">// Dependencies and peer dependency definitions (pg)</span></div>
              <div className="ml-4">├── tsup.config.ts <span className="text-gray-500 italic">// Build configuration</span></div>
            </div>
            <ul className="list-disc pl-6 space-y-3 text-gray-700 mb-6">
              <li><code>src/index.ts</code>: The single source of truth. It exports the factory <code>createPostgresDatabaseAdapter</code> which returns an object satisfying the <code>DatabaseAdapter</code> interface. It implements connection pool handling and dynamic raw SQL generation for both strategies. Developers should not modify this package file directly.</li>
            </ul>
          </section>

          {/* 4. Creating a New Tenant */}
          <section id="4-creating-a-new-tenant">
            <SectionHeading id="4-creating-a-new-tenant" icon={<Box className="text-[#087ea4] w-6 h-6" />}>
              4. Creating a New Tenant
            </SectionHeading>
            <p className="text-gray-700 mb-4">When your application (or control plane) registers a new tenant, you pass the `Tenant` object to the adapter. The adapter then provisions the database structure based on the tenant's configured <code>strategy</code>.</p>
            
            <h4 className="font-semibold text-gray-900 mt-6 mb-2">Step-by-step Provisioning:</h4>
            <ol className="list-decimal pl-6 space-y-4 text-gray-700 mb-6">
              <li>
                <strong>Tenant Creation:</strong> You create a <code>Tenant</code> record in your primary control-plane database (e.g. using <code><Link href="/docs/tenant-core" className="text-[#087ea4] hover:underline">tenant-core</Link></code>). The record includes <code>slug</code> and <code>strategy</code> (either <code>'schema'</code> or <code>'database'</code>).
              </li>
              <li>
                <strong>Provisioning:</strong> You call <code>await dbAdapter.createTenantDatabase(tenant)</code>. 
                <br/> - If schema: executes <code>CREATE SCHEMA IF NOT EXISTS "slug"</code>.
                <br/> - If database: connects outside a transaction and executes <code>CREATE DATABASE "tenant_slug" TEMPLATE template1</code>.
              </li>
              <li>
                <strong>Migrations:</strong> You call <code>await dbAdapter.migrateTenant(tenant, './migrations')</code>. The adapter reads <code>.sql</code> files, switches to the correct tenant context, and executes the SQL to build tables.
              </li>
              <li>
                <strong>Seeding:</strong> Optionally, you call <code>await dbAdapter.seedTenant(tenant, async (client) =&gt; {"{ ... }"})</code>.
              </li>
            </ol>
            <CodeSnippet code={`import { Pool } from 'pg';
import { createPostgresDatabaseAdapter } from '@node-tenant/tenant-postgres';

const adminPool = new Pool({ connectionString: process.env.PG_ADMIN_URL });

const dbAdapter = createPostgresDatabaseAdapter({
  adminPool,
  // Required if using 'database' strategy to connect to the new physical DB
  getTenantPool: (slug) => new Pool({ connectionString: \`postgres://user:pass@host/tenant_\${slug}\` }),
});

// Example provisioning function in your app
async function onTenantSignup(tenantData) {
  const tenant = { id: 1, slug: 'acme', strategy: 'schema' }; // Mock tenant
  
  // 1. Creates the Schema
  await dbAdapter.createTenantDatabase(tenant);
  
  // 2. Runs table creation scripts from folder
  await dbAdapter.migrateTenant(tenant, './src/migrations');
  
  console.log("Tenant created!");
}`} />
          </section>

          {/* 5. Database Setup */}
          <section id="5-database-setup">
            <SectionHeading id="5-database-setup" icon={<Database className="text-[#087ea4] w-6 h-6" />}>
              5. Database Setup
            </SectionHeading>
            <p className="text-gray-700 mb-4">
              To utilize <code>tenant-postgres</code>, you must configure standard <code>pg</code> connection pools and provide them to the adapter.
            </p>
            <ul className="list-disc pl-6 space-y-2 text-gray-700 mb-6">
              <li><strong>Admin Pool:</strong> Passed via <code>options.adminPool</code>. This connects to your primary database (often named <code>postgres</code> or your app's main DB). It is used to execute <code>CREATE DATABASE</code> and to serve all queries for <code>schema</code>-strategy tenants.</li>
              <li><strong>Tenant Pool Factory:</strong> Passed via <code>options.getTenantPool</code>. If you use the <code>database</code> strategy, the adapter calls this function to get a dedicated <code>Pool</code> for <code>tenant_&lt;slug&gt;</code>.</li>
              <li><strong>Template Database:</strong> When using the <code>database</code> strategy, Postgres creates the new database by cloning a template. By default, this is <code>template1</code>, but you can override it via <code>options.template</code>.</li>
            </ul>
            
            <h4 className="font-semibold text-gray-900 mt-6 mb-2">Native Migrations & Seeding</h4>
            <Alert type="tip">
              <strong>Migrations ARE natively supported!</strong> Unlike many ORM wrappers, this adapter includes a lightweight, raw SQL migration runner specifically designed for multi-tenancy.
            </Alert>
            <p className="text-gray-700 mb-4">
              <strong>How migrations work:</strong> When you call <code>migrateTenant(tenant, migrationPath)</code>, the adapter reads all <code>.sql</code> files in the provided directory, sorts them alphabetically, switches the PostgreSQL connection to the correct tenant (setting <code>search_path</code> if needed), and executes the raw SQL.
            </p>
            <p className="text-gray-700 mb-4">
              <em>Note:</em> The adapter executes the SQL blindly; it does not currently maintain a <code>migrations_history</code> table natively to track state. The consuming application must ensure migrations are idempotent (e.g., <code>CREATE TABLE IF NOT EXISTS</code>) or manage state tracking manually in the <code>seedFn</code>.
            </p>
          </section>

          {/* 6. Environment Variables */}
          <section id="6-environment-variables">
            <SectionHeading id="6-environment-variables" icon={<Settings className="text-[#087ea4] w-6 h-6" />}>
              6. Environment Variables
            </SectionHeading>
            <p className="text-gray-700 mb-4">
              <code>tenant-postgres</code> itself reads no environment variables directly. Your application uses them to initialize the <code>pg</code> Pools that you pass to the adapter.
            </p>
            
            <div className="overflow-x-auto rounded-xl border border-gray-200 mb-6">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200">
                    <th className="py-3 px-4 text-sm font-semibold text-gray-700">Variable</th>
                    <th className="py-3 px-4 text-sm font-semibold text-gray-700">Required</th>
                    <th className="py-3 px-4 text-sm font-semibold text-gray-700">Example</th>
                    <th className="py-3 px-4 text-sm font-semibold text-gray-700">Purpose</th>
                    <th className="py-3 px-4 text-sm font-semibold text-gray-700">Used By</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b border-gray-100">
                    <td className="py-3 px-4 text-sm font-mono text-gray-800">PG_ADMIN_URL</td>
                    <td className="py-3 px-4 text-sm text-gray-700">Yes</td>
                    <td className="py-3 px-4 text-sm font-mono text-gray-600">postgres://user:pass@localhost:5432/main</td>
                    <td className="py-3 px-4 text-sm text-gray-700">Connection string for the control-plane/admin pool.</td>
                    <td className="py-3 px-4 text-sm text-gray-700">App (<code>pg.Pool</code>)</td>
                  </tr>
                  <tr className="border-b border-gray-100">
                    <td className="py-3 px-4 text-sm font-mono text-gray-800">PG_TENANT_BASE_URL</td>
                    <td className="py-3 px-4 text-sm text-gray-700">Optional</td>
                    <td className="py-3 px-4 text-sm font-mono text-gray-600">postgres://user:pass@localhost:5432</td>
                    <td className="py-3 px-4 text-sm text-gray-700">Base connection string to generate DB-per-tenant URLs.</td>
                    <td className="py-3 px-4 text-sm text-gray-700">App (<code>getTenantPool</code>)</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* 7. Running Locally */}
          <section id="7-running-locally">
            <SectionHeading id="7-running-locally" icon={<Terminal className="text-[#087ea4] w-6 h-6" />}>
              7. Running Locally
            </SectionHeading>
            
            <p className="text-gray-700 mb-4">Setting up local development:</p>
            
            <h4 className="font-semibold text-gray-800 mt-4 mb-2">1. Start PostgreSQL & Create Admin Database</h4>
            <p className="text-sm text-gray-600 mb-2">Ensure Postgres is running and create an initial database.</p>
            <CodeSnippet lang="bash" code={`createdb my_admin_db`} />

            <h4 className="font-semibold text-gray-800 mt-4 mb-2">2. Install Dependencies</h4>
            <p className="text-sm text-gray-600 mb-2">Install the tenant adapter and the postgres driver.</p>
            <CodeSnippet lang="bash" code={`npm install @node-tenant/tenant-postgres pg`} />

            <h4 className="font-semibold text-gray-800 mt-4 mb-2">3. Create Migration File</h4>
            <p className="text-sm text-gray-600 mb-2">Create a test SQL migration file at <code>./migrations/001_init.sql</code>.</p>
            <CodeSnippet lang="sql" code={`CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255) NOT NULL
);`} />

            <h4 className="font-semibold text-gray-800 mt-4 mb-2">4. Provision and Query a Tenant</h4>
            <p className="text-sm text-gray-600 mb-2">Write a quick Node script to test the adapter.</p>
            <CodeSnippet lang="typescript" code={`import { Pool } from 'pg';
import { createPostgresDatabaseAdapter } from '@node-tenant/tenant-postgres';

const adminPool = new Pool({ connectionString: 'postgres://localhost:5432/my_admin_db' });
const adapter = createPostgresDatabaseAdapter({ adminPool });
const tenant = { id: 1, slug: 'test_tenant', strategy: 'schema' };

async function run() {
  await adapter.createTenantDatabase(tenant);
  await adapter.migrateTenant(tenant, './migrations');
  
  const client = await adapter.switchTenant(tenant);
  await client.query("INSERT INTO users (name) VALUES ('Alice')");
  
  const res = await client.query("SELECT * FROM users");
  console.log("Tenant Users:", res.rows);
  
  client.release();
}
run();`} />
          </section>

          {/* 8. Deployment Guide */}
          <section id="8-deployment-guide">
            <SectionHeading id="8-deployment-guide" icon={<Server className="text-[#087ea4] w-6 h-6" />}>
              8. Deployment Guide
            </SectionHeading>
            <Alert type="note">
              PM2, PgBouncer, Nginx, Docker, and SSL are deployment/infrastructure tools used by the consuming application. <code>tenant-postgres</code> does not automatically configure or manage them.
            </Alert>
            <p className="text-gray-700 mb-4">PostgreSQL multi-tenancy heavily relies on connection limits. Keep these in mind for production:</p>
            
            <ol className="list-decimal pl-6 space-y-3 text-gray-700 mb-6">
              <li><strong>Connection Limits:</strong> A default Postgres server usually limits connections to 100. If you use the <code>database</code> strategy for 50 tenants, and each creates a pool of 10 connections, your app will crash. You <strong>must</strong> use an external connection pooler like <strong>PgBouncer</strong> if adopting the database strategy at scale.</li>
              <li><strong>Schema Strategy Performance:</strong> The <code>schema</code> strategy is highly efficient for Postgres connections because all tenants share the single <code>adminPool</code>. <code>SET search_path</code> happens on the checked-out connection and costs virtually zero overhead.</li>
              <li><strong>Releasing Clients:</strong> You must <em>always</em> call <code>client.release()</code> after using the client returned by <code>switchTenant(tenant)</code>, or your application will leak connections.</li>
            </ol>
          </section>

          {/* 9. DNS Configuration */}
          <section id="9-dns-configuration">
            <SectionHeading id="9-dns-configuration" icon={<Server className="text-[#087ea4] w-6 h-6" />}>
              9. DNS Configuration
            </SectionHeading>
            <Alert type="note">
              <code>tenant-postgres</code> operates entirely at the PostgreSQL SQL layer. Hostname parsing and tenant-to-subdomain resolution must be implemented by the consuming HTTP application.
            </Alert>
            <p className="text-gray-700 mb-4">For wildcard subdomains (<code>*.example.com</code>), configure a CNAME or A Record. When the request reaches your Node.js app, parse the subdomain (e.g. <code>acme</code>) and use it to look up the <code>Tenant</code> object. Finally, pass that object to <code>adapter.switchTenant(tenant)</code> to retrieve the correctly scoped PostgreSQL client.</p>
          </section>

          {/* 10. Verifying the Deployment */}
          <section id="10-verifying-the-deployment">
            <SectionHeading id="10-verifying-the-deployment" icon={<CheckCircle className="text-[#087ea4] w-6 h-6" />}>
              10. Verifying the Deployment
            </SectionHeading>
            
            <p className="text-gray-700 mb-4">Verify your production databases using `psql`.</p>
            
            <h4 className="font-semibold text-gray-800 mt-4 mb-2">1. Verify Database Strategy Creation</h4>
            <p className="text-sm text-gray-600 mb-2">Check if databases were physically created.</p>
            <CodeSnippet lang="sql" code={`SELECT datname FROM pg_database WHERE datname LIKE 'tenant_%';`} />
            
            <h4 className="font-semibold text-gray-800 mt-4 mb-2">2. Verify Schema Strategy Creation</h4>
            <p className="text-sm text-gray-600 mb-2">Connect to the admin database and list schemas.</p>
            <CodeSnippet lang="sql" code={`\\dn`} />
            
            <h4 className="font-semibold text-gray-800 mt-4 mb-2">3. Verify search_path</h4>
            <p className="text-sm text-gray-600 mb-2">When running your Node.js app, you can log the active path.</p>
            <CodeSnippet lang="typescript" code={`const client = await adapter.switchTenant(tenant);
const res = await client.query("SHOW search_path");
console.log(res.rows[0]); // Should print the tenant slug`} />
          </section>

          {/* 11. Common Problems */}
          <section id="11-common-problems">
            <SectionHeading id="11-common-problems" icon={<AlertCircle className="text-[#087ea4] w-6 h-6" />}>
              11. Common Problems
            </SectionHeading>
            
            <div className="overflow-x-auto rounded-xl border border-gray-200 mb-6">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200">
                    <th className="py-3 px-4 text-sm font-semibold text-gray-700">Symptom</th>
                    <th className="py-3 px-4 text-sm font-semibold text-gray-700">Cause</th>
                    <th className="py-3 px-4 text-sm font-semibold text-gray-700">Solution</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="py-3 px-4 text-sm text-gray-800">Connection pool exhaustion / Timeout</td>
                    <td className="py-3 px-4 text-sm text-gray-700">Failing to call <code>client.release()</code> after queries finish.</td>
                    <td className="py-3 px-4 text-sm text-gray-700">Always wrap query logic in <code>try/finally</code> blocks and call <code>client.release()</code>.</td>
                  </tr>
                  <tr className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="py-3 px-4 text-sm text-gray-800">Permission denied to create database</td>
                    <td className="py-3 px-4 text-sm text-gray-700">The Postgres user associated with <code>adminPool</code> lacks the <code>CREATEDB</code> role.</td>
                    <td className="py-3 px-4 text-sm text-gray-700">Run <code>ALTER USER my_user CREATEDB;</code> via a superuser account.</td>
                  </tr>
                  <tr className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="py-3 px-4 text-sm text-gray-800">"schema already exists" during migrations</td>
                    <td className="py-3 px-4 text-sm text-gray-700">Migration <code>.sql</code> files are not idempotent.</td>
                    <td className="py-3 px-4 text-sm text-gray-700">Use <code>CREATE TABLE IF NOT EXISTS</code> in raw SQL migration files.</td>
                  </tr>
                  <tr className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="py-3 px-4 text-sm text-gray-800"><code>migrateAll</code> throws an error</td>
                    <td className="py-3 px-4 text-sm text-gray-700">The adapter intentionally blocks this method.</td>
                    <td className="py-3 px-4 text-sm text-gray-700">Iterate over your tenants array via your Control Plane storage, and call <code>migrateTenant</code> in a loop.</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* 12. Best Practices */}
          <section id="12-best-practices">
            <SectionHeading id="12-best-practices" icon={<Shield className="text-[#087ea4] w-6 h-6" />}>
              12. Best Practices
            </SectionHeading>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
              <div className="bg-white border border-gray-200 rounded-lg p-5">
                <h4 className="font-bold text-gray-900 mb-2">Database Architecture</h4>
                <ul className="list-disc pl-5 space-y-1.5 text-sm text-gray-700">
                  <li><strong>Strategy Choice:</strong> Default to the <code>schema</code> strategy for typical SaaS apps to share connection pools efficiently. Use the <code>database</code> strategy only if strict physical compliance separation is mandated.</li>
                  <li><strong>Template Database:</strong> For the database strategy, create a custom <code>template_tenant</code> database with pre-installed extensions (like <code>uuid-ossp</code>) and configure the adapter to use it via <code>options.template</code>.</li>
                </ul>
              </div>
              <div className="bg-white border border-gray-200 rounded-lg p-5">
                <h4 className="font-bold text-gray-900 mb-2">Security & Isolation</h4>
                <ul className="list-disc pl-5 space-y-1.5 text-sm text-gray-700">
                  <li><strong>search_path Injection:</strong> The adapter wraps the tenant slug in double quotes (<code>SET search_path TO "slug"</code>), preventing basic SQL injection, but validate slugs rigorously on tenant creation.</li>
                  <li><strong>Idempotent Migrations:</strong> Because this adapter uses raw SQL execution, structure all migrations carefully.</li>
                </ul>
              </div>
            </div>
          </section>

          {/* 13. Internal Workflow */}
          <section id="13-internal-workflow">
            <SectionHeading id="13-internal-workflow" icon={<RefreshCw className="text-[#087ea4] w-6 h-6" />}>
              13. Internal Workflow
            </SectionHeading>
            <p className="text-gray-700 mb-4">The following diagram illustrates the internal PostgreSQL request lifecycle implemented by this adapter:</p>
            
            <CodeSnippet lang="mermaid" code={`flowchart TD
    A[Client Request] --> B[App resolves Tenant Object]
    B --> C["dbAdapter.switchTenant(tenant)"]
    C --> D{tenant.strategy}
    D -- "database" --> E["getTenantPool(slug)"]
    D -- "schema" --> F["adminPool"]
    E --> G[pool.connect()]
    F --> G
    G --> H{tenant.strategy}
    H -- "schema" --> I["client.query('SET search_path TO slug')"]
    H -- "database" --> J[No operation required]
    I --> K[Return PoolClient]
    J --> K
    K --> L[App executes SQL Query]
    L --> M["client.release()"]`} />
            
            <p className="text-gray-700 mb-4 mt-6">
              <strong>Explanation:</strong> The adapter handles the complexity of obtaining the correct connection. If the tenant uses the schema strategy, it pulls a connection from the main pool and modifies its search path dynamically. If it's a database strategy, it asks the app for the custom pool and uses it.
            </p>
          </section>

          {/* 14. FAQs */}
          <section id="14-faqs">
            <SectionHeading id="14-faqs" icon={<HelpCircle className="text-[#087ea4] w-6 h-6" />}>
              14. FAQs
            </SectionHeading>
            <div className="space-y-4">
              <div>
                <h4 className="font-semibold text-gray-900">Does every tenant have a separate PostgreSQL database or schema?</h4>
                <p className="text-sm text-gray-700 mt-1">It depends entirely on the <code>strategy</code> property of the Tenant object. You can even mix them in the same application!</p>
              </div>
              <div>
                <h4 className="font-semibold text-gray-900">Does it provide migrations?</h4>
                <p className="text-sm text-gray-700 mt-1">Yes, natively! Passing a folder of <code>.sql</code> files to <code>migrateTenant</code> will sequentially execute them in the tenant's isolated context.</p>
              </div>
              <div>
                <h4 className="font-semibold text-gray-900">How should a tenant be deleted?</h4>
                <p className="text-sm text-gray-700 mt-1">Call <code>deleteTenantDatabase(tenant)</code>. For the database strategy, it safely terminates active connections (<code>pg_terminate_backend</code>) before dropping the database.</p>
              </div>
              <div>
                <h4 className="font-semibold text-gray-900">Does it configure PM2, PgBouncer, or Nginx?</h4>
                <p className="text-sm text-gray-700 mt-1">No. It operates strictly at the application SQL driver layer.</p>
              </div>
            </div>
          </section>

          {/* 15. Deployment Checklist */}
          <section id="15-deployment-checklist">
            <SectionHeading id="15-deployment-checklist" icon={<ListTodo className="text-[#087ea4] w-6 h-6" />}>
              15. Deployment Checklist
            </SectionHeading>
            <p className="text-gray-700 mb-4">Copy this checklist into your issue tracker before going to production:</p>
            <CodeSnippet lang="markdown" code={`- [ ] Node.js version verified
- [ ] Dependencies installed (pg)
- [ ] Production environment variables configured
- [ ] PostgreSQL production server configured
- [ ] PostgreSQL roles/permissions verified (CREATEDB if using 'database' strategy)
- [ ] Connection pool configuration verified (PgBouncer evaluated for 'database' strategy)
- [ ] Migration files (.sql) are idempotent
- [ ] Tenant creation tested
- [ ] Tenant isolation (schema path or db) tested
- [ ] Application build completed
- [ ] PM2 configured
- [ ] Reverse proxy configured
- [ ] SSL configured
- [ ] DNS configured
- [ ] Wildcard DNS configured if required
- [ ] APIs verified
- [ ] PostgreSQL queries correctly releasing clients (client.release())
- [ ] Logs verified
- [ ] Backups configured
- [ ] Restore process tested`} />
          </section>

        </main>
      </div>
    </div>
  );
}
