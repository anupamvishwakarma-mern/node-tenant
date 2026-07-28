"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Database,
  Copy,
  Check,
  ArrowLeft,
  Terminal,
  ChevronRight,
  Info,
  Package,
  Home,
  ExternalLink,
  Code,
  Box,
  AlertCircle,
  Lightbulb
} from "lucide-react";

// ─── Reusable Code Snippet with copy button ───────────────────────────────────
const CodeSnippet: React.FC<{ code: string; lang?: string }> = ({ code }) => {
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
        "import","from","const","let","await","async","function","export",
        "class","new","return","type","interface","extends","true","false",
        "default","switch","case","if","else","try","catch","throw",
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
    note: { cls: "alert-note", Icon: Info, label: "Note" },
    tip: { cls: "alert-tip", Icon: Lightbulb, label: "Tip" },
    warning: { cls: "alert-warning", Icon: AlertCircle, label: "Warning" },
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

// ─── TOC sidebar items ─────────────────────────────────────────────────────────
const toc = [
  { id: "overview", label: "Overview" },
  { id: "installation", label: "Installation" },
  { id: "initialization", label: "Initialization" },
  { id: "collections", label: "Collections Created" },
  { id: "integration", label: "Full Integration (Data Plane)" },
];

export default function TenantStorageMongoDbPage() {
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
            <Link href="/" className="flex items-center gap-3 hover:opacity-95 transition-opacity">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#087ea4] text-white font-bold text-lg">NT</div>
              <div>
                <span className="font-bold text-lg tracking-tight text-gray-900">@node-tenant</span>
                <span className="ml-2 rounded bg-gray-100 px-2 py-0.5 text-xs font-semibold text-gray-600">v0.1.0</span>
              </div>
            </Link>
          </div>
          <div className="flex items-center gap-6">
            <Link href="/" className="flex items-center gap-1 text-sm font-semibold text-gray-600 hover:text-[#087ea4] transition-colors">
              <Home className="w-4 h-4" /> Home
            </Link>
            <Link href="/docs" className="flex items-center gap-1 text-sm font-semibold text-gray-600 hover:text-[#087ea4] transition-colors">
              <Code className="w-4 h-4" /> Docs
            </Link>
            <a href="https://github.com/adpulseflow/tenant" target="_blank" rel="noreferrer" className="hidden sm:flex items-center gap-1.5 text-sm font-semibold text-gray-600 hover:text-gray-900 transition-colors">
              GitHub <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </header>

      <div className="flex flex-1">
        <div className="docs-container flex w-full max-w-7xl mx-auto">
          {/* ── Left TOC sidebar ─────────────────────────────────────────────── */}
          <aside className="docs-sidebar hidden md:block w-64 px-5 py-8 border-r border-gray-200">
            <p className="text-xs font-semibold uppercase tracking-widest text-gray-400 mb-4">
              On this page
            </p>
            <nav className="space-y-1">
              {toc.map((item) => (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  className="flex items-center gap-1 text-sm py-1 rounded transition-colors hover:text-[#087ea4] text-gray-700 font-medium"
                >
                  <ChevronRight className="w-3 h-3 text-gray-400 shrink-0" />
                  {item.label}
                </a>
              ))}
            </nav>

            <div className="mt-8 pt-6 border-t border-gray-200">
              <Link href="/docs" className="flex items-center gap-2 text-sm text-gray-500 hover:text-[#087ea4] transition-colors">
                <ArrowLeft className="w-4 h-4" /> Back to Docs
              </Link>
            </div>
          </aside>

          {/* ── Main content ─────────────────────────────────────────────────── */}
          <main className="docs-content flex-1 px-8 py-8 min-w-0">
            <nav className="flex items-center gap-2 text-sm text-gray-400 mb-6">
              <Link href="/docs" className="hover:text-[#087ea4] transition-colors">Docs</Link>
              <ChevronRight className="w-3 h-3" />
              <span className="text-gray-700 font-medium">tenant-storage-mongodb</span>
            </nav>

            <div className="flex items-start gap-4 mb-8">
              <div className="w-12 h-12 rounded-xl bg-green-50 border border-green-100 flex items-center justify-center shrink-0">
                <Database className="w-6 h-6 text-green-600" />
              </div>
              <div>
                <h1 className="text-3xl font-bold text-gray-900 mb-2">MongoDB Storage Adapter</h1>
                <p className="text-gray-600 leading-relaxed max-w-2xl">
                  A high-performance Control Plane storage layer powered entirely by MongoDB. Store and manage your tenants, domains, and organizations using a single native <code>MongoClient</code> instance.
                </p>
              </div>
            </div>

            <div className="flex gap-3 mb-10">
              <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-mono font-semibold border bg-green-50 border-green-200 text-green-700">
                <Package className="w-3 h-3" /> @node-tenant/tenant-storage-mongodb
              </span>
            </div>

            <section id="overview">
              <SectionHeading id="overview" icon={<Info className="text-[#087ea4] w-6 h-6" />}>
                Overview
              </SectionHeading>
              <p className="text-gray-700 mb-4 leading-relaxed">
                By default, the <code>@node-tenant/tenant</code> platform provides SQL-based adapters (like Prisma or TypeORM) to act as the <strong>Control Plane</strong>. However, if your entire infrastructure is built on MongoDB and you prefer to keep it that way, you can use <code>@node-tenant/tenant-storage-mongodb</code> to use MongoDB as your centralized tenant metadata store.
              </p>
              <Alert type="tip">
                This package replaces the need for Prisma, TypeORM, or Sequelize. You can use it in combination with <code>tenant-mongodb</code> or <code>tenant-mongoose</code> to achieve a 100% MongoDB architecture.
              </Alert>
              <Alert type="warning">
                Just like all other storage adapters, this package only reads and writes metadata. To actually manage the tenant lifecycle, you must pass this storage adapter into the <Link href="/docs/tenant-core" className="text-[#087ea4] hover:underline font-semibold">@node-tenant/tenant-core</Link> engine.
              </Alert>
            </section>

            <hr className="my-10 border-gray-100" />

            <section id="installation">
              <SectionHeading id="installation" icon={<Terminal className="text-[#087ea4] w-6 h-6" />}>
                Installation
              </SectionHeading>
              
              <div className="flex border-b border-gray-200 mb-0 bg-gray-50 px-1 pt-1 rounded-t-lg gap-1">
                {(["npm", "pnpm", "yarn"] as const).map((pm) => (
                  <button
                    key={pm}
                    onClick={() => setPkgMgr(pm)}
                    className={`px-4 py-2 text-sm font-medium rounded-t-md transition-all ${
                      pkgMgr === pm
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
${installCmd("@node-tenant/tenant-storage-mongodb")}
${installCmd("mongodb")} # required peer dependency`}
              />
            </section>

            <hr className="my-10 border-gray-100" />

            <section id="initialization">
              <SectionHeading id="initialization" icon={<Box className="text-[#087ea4] w-6 h-6" />}>
                Initialization
              </SectionHeading>
              <p className="text-gray-700 mb-4 leading-relaxed">
                Using this adapter is incredibly straightforward. Connect your <code>MongoClient</code>, select the master database, and initialize the adapter.
              </p>
              
              <CodeSnippet
                code={`import { MongoClient } from 'mongodb';
import { TenantManager } from '@node-tenant/tenant-core';
import { createMongoStorage } from '@node-tenant/tenant-storage-mongodb';

// 1. Connect to MongoDB
const mongoClient = new MongoClient("mongodb://localhost:27017/");
await mongoClient.connect();

// 2. Select the "master" database for control layer data
const masterDb = mongoClient.db('master_tenants_db');

// 3. Create the storage adapter
const storage = createMongoStorage(masterDb);

// 4. Initialize the Tenant Manager
const manager = new TenantManager({ storage });

// Example: Create a new tenant
await manager.createTenant({
  name: 'Acme Corp',
  slug: 'acme',
  status: 'active',
  strategy: 'database',
});`}
              />
            </section>

            <hr className="my-10 border-gray-100" />

            <section id="collections">
              <SectionHeading id="collections" icon={<Database className="text-[#087ea4] w-6 h-6" />}>
                Collections Created
              </SectionHeading>
              <p className="text-gray-700 mb-4 leading-relaxed">
                Once initialized, the adapter will automatically manage documents inside the following collections within your chosen master database:
              </p>
              <ul className="list-disc pl-6 space-y-2 text-gray-700">
                <li><code>tenants</code>: Stores the core tenant records.</li>
                <li><code>tenant_organizations</code>: Handles hierarchical groups of tenants.</li>
                <li><code>tenant_domains</code>: Stores custom domains mapped to specific tenants.</li>
                <li><code>tenant_relationships</code>: Manages B2B connections between tenants.</li>
                <li><code>resource_shares</code>: Handles cross-tenant access control lists.</li>
                <li><code>audit_logs</code>: An immutable log of mutations applied to tenants.</li>
              </ul>
            </section>

            <hr className="my-10 border-gray-100" />

            <section id="integration">
              <SectionHeading id="integration" icon={<Code className="text-[#087ea4] w-6 h-6" />}>
                Full Integration (Data Plane)
              </SectionHeading>
              <p className="text-gray-700 mb-5">
                Understanding how this package works with your data plane is critical for your multi-tenancy strategy:
              </p>
              <ul className="list-disc list-inside text-gray-700 mb-6 space-y-2">
                <li>
                  <strong>Strategy 1: Database-per-Tenant</strong> (Dedicated Isolation). 
                  If you want every tenant to have their own database, you must pair this package with the <Link href="/docs/tenant-mongodb" className="text-[#087ea4] hover:underline font-semibold">@node-tenant/tenant-mongodb</Link> adapter to automatically provision those isolated databases.
                </li>
                <li>
                  <strong>Strategy 2: Shared Database (`tenantId`)</strong> (Logical Isolation). 
                  If you want all tenants to share the same master database, you only need this storage package and the raw MongoDB driver, filtering queries manually.
                </li>
              </ul>

              <h4 className="font-semibold text-gray-800 mb-2 mt-6">Strategy 1: Database-per-Tenant</h4>
              <p className="text-gray-700 mb-4 text-sm">
                To create a completely isolated MongoDB architecture, wire the Control Plane (this package) alongside the Data Plane (using <Link href="/docs/tenant-mongodb" className="text-[#087ea4] hover:underline">@node-tenant/tenant-mongodb</Link>).
              </p>
              
              <CodeSnippet
                code={`import express from 'express';
import { MongoClient } from 'mongodb';
import { TenantManager } from '@node-tenant/tenant-core';
import { tenantMiddleware, subdomainResolver } from '@node-tenant/tenant-express';
import { createMongoStorage } from '@node-tenant/tenant-storage-mongodb';
import { createMongoDBDatabaseAdapter } from '@node-tenant/tenant-mongodb';

const mongoClient = new MongoClient("mongodb://localhost:27017/");
await mongoClient.connect();

// Setup Control Plane Storage Adapter
const storage = createMongoStorage(mongoClient.db('master_db'));

// Setup Data Plane Database Adapter
const dbAdapter = createMongoDBDatabaseAdapter({
  client: mongoClient,
  dbPrefix: 'tenant_', // Will create: tenant_acme, tenant_globex
});

// Initialize Manager
const manager = new TenantManager({ storage, databaseAdapter: dbAdapter });

const app = express();
app.use(express.json());
app.use(tenantMiddleware({ manager, resolver: subdomainResolver(storage) }));

// Route handlers will automatically connect to the correct database!
app.get('/api/orders', async (req, res) => {
  const db = await dbAdapter.switchTenant((req as any).tenant);
  const orders = await db.collection('orders').find({}).toArray();
  res.json(orders);
});

app.listen(3000);`}
              />

              <h4 className="font-semibold text-gray-800 mb-2 mt-8">Strategy 2: Shared Database (tenantId)</h4>
              <p className="text-gray-700 mb-4 text-sm">
                If you prefer to keep all tenant data in a single shared database, simply omit the database adapter entirely and filter by <code>tenantId</code> in your queries.
              </p>

              <CodeSnippet
                code={`import express from 'express';
import { MongoClient } from 'mongodb';
import { TenantManager } from '@node-tenant/tenant-core';
import { tenantMiddleware, subdomainResolver } from '@node-tenant/tenant-express';
import { createMongoStorage } from '@node-tenant/tenant-storage-mongodb';

const mongoClient = new MongoClient("mongodb://localhost:27017/");
await mongoClient.connect();

const masterDb = mongoClient.db('master_db');
const storage = createMongoStorage(masterDb);

// Omit databaseAdapter from Manager
const manager = new TenantManager({ storage });

const app = express();
app.use(express.json());
app.use(tenantMiddleware({ manager, resolver: subdomainResolver(storage) }));

// Route handlers connect to masterDb and filter manually
app.get('/api/orders', async (req, res) => {
  const tenant = (req as any).tenant;
  const orders = await masterDb.collection('orders').find({ tenantId: tenant.id }).toArray();
  res.json(orders);
});

app.listen(3000);`}
              />
            </section>
          </main>
        </div>
      </div>
    </div>
  );
}
