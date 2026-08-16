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
  FolderTree,
  Server,
  Settings,
  Shield,
  CheckCircle,
  HelpCircle,
  ListTodo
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
      if (line.trim().startsWith("//") || line.trim().startsWith("#")) {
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
        <code>{lang === 'markdown' || lang === 'mermaid' || lang === 'text' || lang === 'bash' ? code : highlightCode(code)}</code>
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

export default function TenantMongooseDocumentation() {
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
            <span className="text-gray-700 font-medium">tenant-mongoose</span>
          </nav>

          {/* Page hero */}
          <div className="flex items-start gap-4 mb-10 pb-10 border-b border-gray-100">
            <div className="w-14 h-14 rounded-2xl bg-green-50 border border-green-100 flex items-center justify-center shrink-0">
              <Layers className="w-7 h-7 text-green-600" />
            </div>
            <div>
              <h1 className="text-4xl font-extrabold text-gray-900 mb-3 tracking-tight">
                tenant-mongoose Documentation
              </h1>
              <p className="text-lg text-gray-600 leading-relaxed">
                Complete, production-ready guide for the <code>@node-tenant/tenant-mongoose</code> package.
              </p>
            </div>
          </div>

          {/* 1. Introduction */}
          <section id="1-introduction">
            <SectionHeading id="1-introduction" icon={<BookOpen className="text-[#087ea4] w-6 h-6" />}>
              1. Introduction
            </SectionHeading>
            <p className="text-gray-700 mb-4 leading-relaxed">
              <strong>What is `tenant-mongoose`?</strong><br/>
              It is a per-request Mongoose connection router for the <code>@node-tenant</code> ecosystem. It reads the active tenant context and automatically routes every Mongoose model operation to the correct tenant database.
            </p>
            <p className="text-gray-700 mb-4 leading-relaxed">
              <strong>What problem it solves:</strong><br/>
              In a multi-tenant SaaS, you often want a strict <em>database-per-tenant</em> architecture to ensure data isolation. However, manually creating and managing Mongoose connections for every request is tedious and error-prone. <code>tenant-mongoose</code> solves this by caching connections per tenant and providing scoped models on the fly.
            </p>
            <p className="text-gray-700 mb-4 leading-relaxed">
              <strong>How multi-tenancy works specifically in this project:</strong><br/>
              The architecture implemented in the codebase uses <strong>dynamic connection mapping</strong>. 
              1. A request enters the app, and a middleware determines the tenant (e.g., via subdomain).
              2. The middleware sets the tenant slug in the <code><Link href="/docs/tenant-core" className="text-[#087ea4] hover:underline">TenantContextManager</Link></code> (from <code><Link href="/docs/tenant-core" className="text-[#087ea4] hover:underline">tenant-core</Link></code>).
              3. When you use <code>useTenantModel</code>, it retrieves the current slug, fetches (or creates) a cached Mongoose <code>Connection</code> for that slug, and returns a <code>Model</code> bound to that connection.
            </p>
            <div className="bg-gray-50 border-l-4 border-[#087ea4] p-4 my-6 rounded-r-lg">
              <h4 className="font-bold text-gray-900 mb-2">Real-world Analogy</h4>
              <p className="text-sm text-gray-700">
                Imagine a large library where every customer gets their own private bookshelf (Database). You have a standard set of book templates (Mongoose Schemas). When a customer walks in (Request), the librarian (<code><Link href="/docs/tenant-core" className="text-[#087ea4] hover:underline">TenantContextManager</Link></code>) identifies them. The <code>tenant-mongoose</code> tool is an assistant that automatically takes your book template, walks over to that specific customer's bookshelf, and interacts only with the books on that shelf, guaranteeing they never accidentally touch another customer's books.
              </p>
            </div>
            <Alert type="warning">
              <strong>Crucial Distinction:</strong> <code>tenant-mongoose</code> <strong>only</strong> provides request routing and connection caching. It <strong>does not</strong> handle creating tenant records, parsing subdomains, or creating the physical databases. The consuming application (often using <code><Link href="/docs/tenant-express" className="text-[#087ea4] hover:underline">tenant-express</Link></code> and <code><Link href="/docs/tenant-mongodb" className="text-[#087ea4] hover:underline">tenant-mongodb</Link></code>) must implement the tenant identification and provisioning lifecycle.
            </Alert>
          </section>

          {/* 2. Prerequisites */}
          <section id="2-prerequisites">
            <SectionHeading id="2-prerequisites" icon={<CheckCircle className="text-[#087ea4] w-6 h-6" />}>
              2. Prerequisites
            </SectionHeading>
            <p className="text-gray-700 mb-4">Before using <code>tenant-mongoose</code>, your environment must meet the following requirements:</p>
            <ul className="list-disc pl-6 space-y-2 text-gray-700 mb-6">
              <li><strong>Node.js:</strong> Version 16.x or higher (required for modern ES Modules and AsyncLocalStorage support).</li>
              <li><strong>Package Manager:</strong> npm, pnpm, or yarn.</li>
              <li><strong>MongoDB:</strong> A running MongoDB instance (v4.4+ recommended).</li>
              <li><strong>Mongoose:</strong> <code>&gt;= 7.0.0</code> (required as a peer dependency for proper schema and connection typing).</li>
              <li><strong>@node-tenant/tenant-core:</strong> <code>^0.1.0</code> (required for the <code><Link href="/docs/tenant-core" className="text-[#087ea4] hover:underline">TenantContextManager</Link></code> which drives the isolation).</li>
              <li><strong>Required Knowledge:</strong> Basic understanding of Express (or similar frameworks), standard Mongoose models, and asynchronous JavaScript.</li>
            </ul>
          </section>

          {/* 3. Project Structure */}
          <section id="3-project-structure">
            <SectionHeading id="3-project-structure" icon={<FolderTree className="text-[#087ea4] w-6 h-6" />}>
              3. Project Structure
            </SectionHeading>
            <p className="text-gray-700 mb-4">The actual internal structure of the <code>tenant-mongoose</code> package is highly focused and minimalistic:</p>
            <div className="bg-gray-900 text-gray-300 p-4 rounded-lg font-mono text-sm mb-6">
              <div>packages/tenant-mongoose/</div>
              <div className="ml-4">├── src/</div>
              <div className="ml-8 text-blue-400">└── index.ts <span className="text-gray-500 italic">// Core logic (createConnectionPool, useTenantModel)</span></div>
              <div className="ml-4">├── package.json <span className="text-gray-500 italic">// Dependencies and peer dependency definitions</span></div>
              <div className="ml-4">├── tsup.config.ts <span className="text-gray-500 italic">// Build configuration for bundling</span></div>
              <div className="ml-4">└── README.md <span className="text-gray-500 italic">// High-level package overview</span></div>
            </div>
            <ul className="list-disc pl-6 space-y-3 text-gray-700 mb-6">
              <li><code>src/index.ts</code>: The single source of truth. It exports the factory function <code>createConnectionPool</code>, and the hooks <code>useTenantConnection</code> and <code>useTenantModel</code>. Developers consume these exports but should never modify this file directly.</li>
              <li><code>package.json</code>: Manages dependencies. Note that <code>mongoose</code> is a peer dependency, meaning your consuming application must provide it.</li>
            </ul>
          </section>

          {/* 4. Creating a New Tenant */}
          <section id="4-creating-a-new-tenant">
            <SectionHeading id="4-creating-a-new-tenant" icon={<Box className="text-[#087ea4] w-6 h-6" />}>
              4. Creating a New Tenant
            </SectionHeading>
            <Alert type="note">
              <code>tenant-mongoose</code> <strong>does not automatically create tenants</strong>. Tenant creation must be managed by the consuming application (often using <code><Link href="/docs/tenant-core" className="text-[#087ea4] hover:underline">tenant-core</Link></code> and <code><Link href="/docs/tenant-mongodb" className="text-[#087ea4] hover:underline">tenant-mongodb</Link></code>).
            </Alert>
            <p className="text-gray-700 mb-4">However, once a tenant is established in your system, here is how <code>tenant-mongoose</code> integrates with the tenant lifecycle during a request:</p>
            
            <h4 className="font-semibold text-gray-900 mt-6 mb-2">Step-by-step Request Flow:</h4>
            <ol className="list-decimal pl-6 space-y-4 text-gray-700 mb-6">
              <li>
                <strong>Tenant Identification:</strong> The consuming app uses a middleware (e.g., <code><Link href="/docs/tenant-express" className="text-[#087ea4] hover:underline">tenantMiddleware</Link></code>) to parse the request (like extracting "acme" from <code>acme.example.com</code>).
              </li>
              <li>
                <strong>Context Registration:</strong> The middleware sets the active tenant in the global <code><Link href="/docs/tenant-core" className="text-[#087ea4] hover:underline">TenantContextManager</Link></code>.
              </li>
              <li>
                <strong>Tenant Initialization in Mongoose:</strong> Inside your route handler, you call <code>useTenantModel('User', UserSchema, getConnection)</code>.
              </li>
              <li>
                <strong>Database Resolution:</strong> <code>useTenantModel</code> reads the context, gets the slug "acme", and asks the connection pool for a connection. If it's the first time, it connects to <code>mongodb://.../tenant_acme</code>.
              </li>
              <li>
                <strong>Execution:</strong> It returns a standard Mongoose model bound exclusively to <code>tenant_acme</code>.
              </li>
            </ol>
            <CodeSnippet code={`import { createConnectionPool, useTenantModel } from '@node-tenant/tenant-mongoose';
import { UserSchema } from './schemas/user';

// 1. Initialize the pool once
const getConnection = createConnectionPool('mongodb://localhost:27017', 'tenant_');

// 2. Inside a request handler (where TenantContextManager is active)
app.post('/api/users', async (req, res) => {
  // Retrieves the connection for the current tenant and binds the UserSchema
  const User = useTenantModel('User', UserSchema, getConnection);
  
  const user = new User(req.body);
  await user.save(); // Saves to the tenant's isolated DB!
  res.json(user);
});`} />
          </section>

          {/* 5. Database Setup */}
          <section id="5-database-setup">
            <SectionHeading id="5-database-setup" icon={<Database className="text-[#087ea4] w-6 h-6" />}>
              5. Database Setup
            </SectionHeading>
            <p className="text-gray-700 mb-4">
              The database setup revolves around the <code>createConnectionPool</code> function. 
            </p>
            <ul className="list-disc pl-6 space-y-2 text-gray-700 mb-6">
              <li><strong>MongoDB Connection:</strong> You must provide a base URI <em>without</em> a specific database name (e.g., <code>mongodb://localhost:27017</code>).</li>
              <li><strong>Tenant Databases:</strong> Databases are determined dynamically. <code>baseUri + '/' + dbPrefix + slug</code>. MongoDB creates these databases automatically the first time a document is inserted.</li>
              <li><strong>Connection Lifecycle & Caching:</strong> <code>tenant-mongoose</code> implements a built-in memory cache (<code>Map&lt;string, Connection&gt;</code>). Connections are reused for subsequent requests from the same tenant, avoiding handshake overhead.</li>
              <li><strong>Mongoose Models:</strong> Models are compiled lazily and cached on the connection object.</li>
            </ul>
            
            <Alert type="warning">
              <code>tenant-mongoose</code> does <strong>not</strong> provide native migration or seeding functionality. Developers must handle schema migrations and data seeding in the consuming application, typically by iterating over all known tenants in the control plane and running scripts against each tenant database.
            </Alert>
          </section>

          {/* 6. Environment Variables */}
          <section id="6-environment-variables">
            <SectionHeading id="6-environment-variables" icon={<Settings className="text-[#087ea4] w-6 h-6" />}>
              6. Environment Variables
            </SectionHeading>
            <p className="text-gray-700 mb-4">
              <code>tenant-mongoose</code> does not read environment variables directly from <code>process.env</code>. The consuming application must pass configuration to the package. Below are the standard variables required by your setup:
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
                    <td className="py-3 px-4 text-sm font-mono text-gray-800">MONGODB_URI</td>
                    <td className="py-3 px-4 text-sm text-gray-700">Yes</td>
                    <td className="py-3 px-4 text-sm font-mono text-gray-600">mongodb://localhost:27017</td>
                    <td className="py-3 px-4 text-sm text-gray-700">Base connection string without database name.</td>
                    <td className="py-3 px-4 text-sm text-gray-700">App (passed to <code>createConnectionPool</code>)</td>
                  </tr>
                  <tr className="border-b border-gray-100">
                    <td className="py-3 px-4 text-sm font-mono text-gray-800">PORT</td>
                    <td className="py-3 px-4 text-sm text-gray-700">Optional</td>
                    <td className="py-3 px-4 text-sm font-mono text-gray-600">3000</td>
                    <td className="py-3 px-4 text-sm text-gray-700">Port for the web server.</td>
                    <td className="py-3 px-4 text-sm text-gray-700">App (Express)</td>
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
            
            <p className="text-gray-700 mb-4">Follow these steps to set up a local development environment using the package:</p>
            
            <h4 className="font-semibold text-gray-800 mt-4 mb-2">1. Install Dependencies</h4>
            <p className="text-sm text-gray-600 mb-2">This installs the core packages required by your Express app.</p>
            <CodeSnippet lang="bash" code={`npm install @node-tenant/tenant-core @node-tenant/tenant-mongoose mongoose express`} />
            <p className="text-sm text-gray-600 mb-4">After execution, verify that <code>node_modules</code> is populated and <code>mongoose</code> is installed without peer dependency warnings.</p>

            <h4 className="font-semibold text-gray-800 mt-4 mb-2">2. Set Environment Variables</h4>
            <p className="text-sm text-gray-600 mb-2">Create a <code>.env</code> file in your project root.</p>
            <CodeSnippet lang="bash" code={`export MONGODB_URI="mongodb://localhost:27017"
export PORT="3000"`} />
            
            <h4 className="font-semibold text-gray-800 mt-4 mb-2">3. Start the Application</h4>
            <p className="text-sm text-gray-600 mb-2">Run your Express server using a local runner like <code>ts-node</code> or <code>tsx</code>.</p>
            <CodeSnippet lang="bash" code={`npx tsx src/index.ts`} />
            <p className="text-sm text-gray-600 mb-4">You should expect the server to bind to port 3000. Connections to MongoDB will be established lazily upon the first request.</p>

            <h4 className="font-semibold text-gray-800 mt-4 mb-2">4. Testing Tenant Isolation</h4>
            <p className="text-sm text-gray-600 mb-2">Use curl with a custom Header to simulate a tenant request (assuming your middleware uses headers for testing).</p>
            <CodeSnippet lang="bash" code={`curl -H "x-tenant-slug: acme" http://localhost:3000/api/users`} />
            <p className="text-sm text-gray-600 mb-4">After execution, expect an empty JSON array <code>[]</code>, and observe in your MongoDB compass that a database named <code>tenant_acme</code> was successfully created.</p>
          </section>

          {/* 8. Deployment Guide */}
          <section id="8-deployment-guide">
            <SectionHeading id="8-deployment-guide" icon={<Server className="text-[#087ea4] w-6 h-6" />}>
              8. Deployment Guide
            </SectionHeading>
            <Alert type="note">
              PM2, Nginx, Docker, and SSL are deployment/process-management tools used by the consuming application. <code>tenant-mongoose</code> does not automatically configure or manage them.
            </Alert>
            <p className="text-gray-700 mb-4">When deploying an application utilizing <code>tenant-mongoose</code> to production, follow standard Node.js/MongoDB procedures:</p>
            
            <ol className="list-decimal pl-6 space-y-3 text-gray-700 mb-6">
              <li><strong>Production Build:</strong> Compile your TypeScript code using <code>tsc</code> or a bundler.</li>
              <li><strong>Environment:</strong> Securely inject <code>MONGODB_URI</code> into the environment. Ensure the database user has permissions to create databases.</li>
              <li><strong>Process Management:</strong> Use PM2 or Docker to run your compiled Node.js application. <code>tenant-mongoose</code>'s connection pool lives in memory per-process. In clustered environments, each process will maintain its own connection pool.</li>
              <li><strong>Reverse Proxy:</strong> Configure Nginx or an API Gateway to forward requests to your Node.js application.</li>
            </ol>
          </section>

          {/* 9. DNS Configuration */}
          <section id="9-dns-configuration">
            <SectionHeading id="9-dns-configuration" icon={<Server className="text-[#087ea4] w-6 h-6" />}>
              9. DNS Configuration
            </SectionHeading>
            <Alert type="note">
              <code>tenant-mongoose</code> operates strictly at the database layer. Hostname parsing and tenant-to-subdomain resolution must be implemented by the consuming application (e.g., using <code><Link href="/docs/tenant-express" className="text-[#087ea4] hover:underline">tenant-express</Link></code>).
            </Alert>
            <p className="text-gray-700 mb-4">If your application uses subdomains for tenant identification, you must configure a Wildcard DNS record:</p>
            <CodeSnippet lang="text" code={`Type: CNAME (or A record)
Name: *
Target: your-app-server.com`} />
            <p className="text-gray-700 mt-4 mb-4">
              <strong>How it works:</strong> If a user visits <code>tenant1.example.com</code>, DNS routes it to your server. Your Express middleware parses <code>tenant1</code> and sets it in context. <code>tenant-mongoose</code> then reads the context and routes queries to <code>tenant_tenant1</code>.
            </p>
          </section>

          {/* 10. Verifying the Deployment */}
          <section id="10-verifying-the-deployment">
            <SectionHeading id="10-verifying-the-deployment" icon={<CheckCircle className="text-[#087ea4] w-6 h-6" />}>
              10. Verifying the Deployment
            </SectionHeading>
            
            <p className="text-gray-700 mb-4">Use the following procedure to verify your production deployment.</p>
            
            <h4 className="font-semibold text-gray-800 mt-4 mb-2">1. Verify API Health</h4>
            <p className="text-sm text-gray-600 mb-2">Test a public health endpoint (assuming you implemented one).</p>
            <CodeSnippet lang="bash" code={`curl http://api.example.com/health`} />
            
            <h4 className="font-semibold text-gray-800 mt-4 mb-2">2. Verify Tenant Creation & Isolation</h4>
            <p className="text-sm text-gray-600 mb-2">Create a test record for <code>tenant_a</code>.</p>
            <CodeSnippet lang="bash" code={`curl -X POST -H "Host: tenant-a.example.com" -d '{"name":"Test"}' http://example.com/api/users`} />
            <p className="text-sm text-gray-600 mb-2">Verify that <code>tenant_b</code> cannot see <code>tenant_a</code>'s data.</p>
            <CodeSnippet lang="bash" code={`curl -H "Host: tenant-b.example.com" http://example.com/api/users`} />
            <p className="text-sm text-gray-600 mb-4">After execution, expect the second command to return an empty array, proving physical database isolation.</p>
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
                    <td className="py-3 px-4 text-sm text-gray-800">Throws <code>TenantContextNotFoundError</code></td>
                    <td className="py-3 px-4 text-sm text-gray-700"><code>useTenantModel</code> was called outside of an active tenant request lifecycle.</td>
                    <td className="py-3 px-4 text-sm text-gray-700">Ensure your route is wrapped in <code><Link href="/docs/tenant-express" className="text-[#087ea4] hover:underline">tenantMiddleware</Link></code> before utilizing Mongoose models.</td>
                  </tr>
                  <tr className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="py-3 px-4 text-sm text-gray-800">Cannot overwrite model once compiled</td>
                    <td className="py-3 px-4 text-sm text-gray-700">Registering the same model schema multiple times on a connection directly.</td>
                    <td className="py-3 px-4 text-sm text-gray-700">Always use <code>useTenantModel</code> which safely manages caching and avoids overwrite errors.</td>
                  </tr>
                  <tr className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="py-3 px-4 text-sm text-gray-800">Database fails to create</td>
                    <td className="py-3 px-4 text-sm text-gray-700">MongoDB URI includes a database name, breaking dynamic routing.</td>
                    <td className="py-3 px-4 text-sm text-gray-700">Ensure <code>MONGODB_URI</code> is just the cluster path without a trailing database name.</td>
                  </tr>
                  <tr className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="py-3 px-4 text-sm text-gray-800">Excessive connection overhead</td>
                    <td className="py-3 px-4 text-sm text-gray-700">Calling <code>createConnectionPool</code> inside a route handler instead of globally.</td>
                    <td className="py-3 px-4 text-sm text-gray-700">Initialize the pool factory once at startup and reuse the instance.</td>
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
                <h4 className="font-bold text-gray-900 mb-2">Database & Security</h4>
                <ul className="list-disc pl-5 space-y-1.5 text-sm text-gray-700">
                  <li><strong>Least-Privilege:</strong> Provide MongoDB credentials that can create/delete databases but not modify admin configurations.</li>
                  <li><strong>Backups:</strong> <code>tenant-mongoose</code> does not handle backups. Configure mongodump at the infrastructure level.</li>
                  <li><strong>Isolation:</strong> Never pass tenant slugs from user input payloads; always derive them securely from server-resolved context (e.g. JWT or subdomain).</li>
                </ul>
              </div>
              <div className="bg-white border border-gray-200 rounded-lg p-5">
                <h4 className="font-bold text-gray-900 mb-2">Performance & Reliability</h4>
                <ul className="list-disc pl-5 space-y-1.5 text-sm text-gray-700">
                  <li><strong>Connection Reuse:</strong> Initialize <code>createConnectionPool</code> globally to utilize caching.</li>
                  <li><strong>Schema Definition:</strong> Define schemas outside request handlers to prevent memory leaks and unnecessary instantiation overhead.</li>
                  <li><strong>Transactions:</strong> Supported inherently. Use <code>const conn = useTenantConnection()</code> and call <code>conn.startSession()</code>.</li>
                </ul>
              </div>
            </div>
          </section>

          {/* 13. Internal Workflow */}
          <section id="13-internal-workflow">
            <SectionHeading id="13-internal-workflow" icon={<RefreshCw className="text-[#087ea4] w-6 h-6" />}>
              13. Internal Workflow
            </SectionHeading>
            <p className="text-gray-700 mb-4">The following diagram illustrates the exact internal request lifecycle handled by the architecture:</p>
            
            <CodeSnippet lang="mermaid" code={`flowchart TD
    A[Client Request] --> B[TenantMiddleware / Auth]
    B --> C[TenantContextManager identifies 'slug']
    C --> D[Express Route Handler]
    D --> E["useTenantModel('User', UserSchema, pool)"]
    E --> F{ConnectionPool has slug?}
    F -- Yes --> G[Return Cached Connection]
    F -- No --> H[mongoose.createConnection]
    H --> I[Cache Connection in Map]
    I --> G
    G --> J[conn.model('User')]
    J --> K[Database Query on tenant_slug]
    K --> L[Tenant-specific Response]`} />
            
            <p className="text-gray-700 mb-4 mt-6">
              <strong>Explanation:</strong> The request enters and the middleware (application responsibility) determines the tenant. <code>tenant-mongoose</code> steps in at <code>useTenantModel</code>, retrieves the cached connection for that specific tenant, and executes the Mongoose query against the physically isolated tenant database.
            </p>
          </section>

          {/* 14. FAQs */}
          <section id="14-faqs">
            <SectionHeading id="14-faqs" icon={<HelpCircle className="text-[#087ea4] w-6 h-6" />}>
              14. FAQs
            </SectionHeading>
            <div className="space-y-4">
              <div>
                <h4 className="font-semibold text-gray-900">Does every tenant have a separate MongoDB database?</h4>
                <p className="text-sm text-gray-700 mt-1">Yes. <code>tenant-mongoose</code> generates a dedicated connection string per tenant slug (e.g. <code>tenant_acme</code>), guaranteeing complete data isolation.</p>
              </div>
              <div>
                <h4 className="font-semibold text-gray-900">Does the package automatically create databases?</h4>
                <p className="text-sm text-gray-700 mt-1">MongoDB naturally creates databases on the first write. However, for formal provisioning, use <code><Link href="/docs/tenant-mongodb" className="text-[#087ea4] hover:underline">tenant-mongodb</Link></code> or handle it in your application layer.</p>
              </div>
              <div>
                <h4 className="font-semibold text-gray-900">Does it provide migrations or seed scripts?</h4>
                <p className="text-sm text-gray-700 mt-1">No. <code>tenant-mongoose</code> only handles query routing. Migrations must be built into the consuming application.</p>
              </div>
              <div>
                <h4 className="font-semibold text-gray-900">Does it configure DNS, PM2, or SSL?</h4>
                <p className="text-sm text-gray-700 mt-1">No. It operates strictly at the application/database layer. Infrastructure configuration is entirely your responsibility.</p>
              </div>
              <div>
                <h4 className="font-semibold text-gray-900">What happens if a tenant database is unavailable?</h4>
                <p className="text-sm text-gray-700 mt-1">Mongoose will throw a connection error or timeout during the request, which should be caught by your global error handler.</p>
              </div>
            </div>
          </section>

          {/* 15. Deployment Checklist */}
          <section id="15-deployment-checklist">
            <SectionHeading id="15-deployment-checklist" icon={<ListTodo className="text-[#087ea4] w-6 h-6" />}>
              15. Deployment Checklist
            </SectionHeading>
            <p className="text-gray-700 mb-4">Copy this checklist into your issue tracker before going to production:</p>
            <CodeSnippet lang="markdown" code={`- [ ] Node.js version verified (v16+)
- [ ] Dependencies installed
- [ ] Production environment variables configured (MONGODB_URI)
- [ ] MongoDB configured
- [ ] MongoDB credentials secured (Least Privilege)
- [ ] Tenant configuration verified
- [ ] Database connectivity verified
- [ ] Tenant creation tested (via consuming app logic)
- [ ] Tenant isolation tested (cross-tenant data checks)
- [ ] Application build completed (TypeScript compiled)
- [ ] PM2 configured
- [ ] Reverse proxy configured
- [ ] SSL configured
- [ ] DNS configured
- [ ] Wildcard DNS configured if required
- [ ] APIs verified
- [ ] Logs verified
- [ ] Backups configured (mongodump/Atlas)
- [ ] Restore process tested
- [ ] Production security verified
- [ ] Final tenant request tested`} />
          </section>

        </main>
      </div>
    </div>
  );
}
