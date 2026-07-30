"use client";
/* eslint-disable react/no-unescaped-entities */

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
                <strong>What is this package?</strong> In a multi-tenant platform, you need a "master database" that keeps track of who all your customers are, what their custom domain names are, and whether their accounts are active. This master database is called the <em>Control Plane</em>. This package is an adapter that teaches the core <code>TenantManager</code> how to save and read this master list using MongoDB.
              </p>
              <div className="bg-blue-50 border-l-4 border-blue-500 p-4 mb-4">
                <h4 className="font-bold text-blue-800 mb-1">Real-world Analogy</h4>
                <p className="text-sm text-blue-900">
                  Imagine you are building a hotel management system. The <code>TenantManager</code> is the Receptionist. But the Receptionist needs a physical ledger to write down the names of the guests. This <code>tenant-storage-mongodb</code> package provides that ledger, formatted specifically for MongoDB!
                </p>
              </div>
              <Alert type="tip">
                If your entire backend is built on MongoDB, you can use this package alongside <code>@node-tenant/tenant-mongodb</code> to create a 100% NoSQL multi-tenant architecture!
              </Alert>
            </section>

            <hr className="my-10 border-gray-100" />

            <section id="installation">
              <SectionHeading id="installation" icon={<Terminal className="text-[#087ea4] w-6 h-6" />}>
                Installation
              </SectionHeading>
              <p className="text-gray-700 mb-4">
                Install this package alongside the core engine. You will also need the official <code>mongodb</code> driver installed in your project.
              </p>
              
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
                <strong>How to use it:</strong> You will connect to MongoDB, select a specific database for your master list (e.g. <code>master_tenants_db</code>), pass that to <code>createMongoStorage</code>, and then give the result to the <code>TenantManager</code>.
              </p>
              
              <CodeSnippet
                code={`import { MongoClient } from 'mongodb';
import { TenantManager } from '@node-tenant/tenant-core';
// Import the MongoDB storage adapter
import { createMongoStorage } from '@node-tenant/tenant-storage-mongodb';

// 1. Connect to your MongoDB server normally
const mongoClient = new MongoClient("mongodb://localhost:27017/");
await mongoClient.connect();

// 2. Choose which database will act as the "master ledger"
const masterDb = mongoClient.db('master_tenants_db');

// 3. Wrap the database in the Storage Adapter so the Manager can understand it
const storage = createMongoStorage(masterDb);

// 4. Initialize the Core Tenant Manager with this storage
const manager = new TenantManager({ storage });

// Example: Create a new customer workspace!
// Behind the scenes, this runs: masterDb.collection('tenants').insertOne(...)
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
                When you run the code above, the adapter will automatically create and manage several MongoDB Collections inside your master database. Here is what they are used for:
              </p>
              <ul className="list-disc pl-6 space-y-2 text-gray-700">
                <li><code>tenants</code>: The main list of all your customers.</li>
                <li><code>tenant_organizations</code>: Used if you want to group multiple tenants under a single parent company.</li>
                <li><code>tenant_domains</code>: Used if you allow customers to map their own custom domains (e.g., <code>app.acme.com</code>).</li>
                <li><code>tenant_relationships</code>: Manages B2B connections between different tenants.</li>
                <li><code>resource_shares</code>: Handles permissions if one tenant shares a file with another tenant.</li>
                <li><code>audit_logs</code>: A permanent history of changes made to tenant settings.</li>
              </ul>
            </section>

            <hr className="my-10 border-gray-100" />

            <section id="integration">
              <SectionHeading id="integration" icon={<Code className="text-[#087ea4] w-6 h-6" />}>
                Full Integration (Data Plane)
              </SectionHeading>
              <p className="text-gray-700 mb-5">
                The Control Plane (this package) manages the master list of customers. But how do you secure the actual user data (the Data Plane)? You have two main choices when using MongoDB:
              </p>
              <ul className="list-disc list-inside text-gray-700 mb-6 space-y-2">
                <li>
                  <strong>Strategy 1: Database-per-Tenant</strong> (Highest Security). 
                  Every single customer gets their own separate MongoDB Database. You will use this package alongside <Link href="/docs/tenant-mongodb" className="text-[#087ea4] hover:underline font-semibold">@node-tenant/tenant-mongodb</Link> to achieve this automatically.
                </li>
                <li>
                  <strong>Strategy 2: Shared Database</strong> (Easiest Setup). 
                  All customers share one giant MongoDB Database. Every document has a <code>tenantId</code> field. You don't need any other packages, you just filter queries manually using the active <code>tenantId</code>.
                </li>
              </ul>

              <h4 className="font-semibold text-gray-800 mb-2 mt-6">Strategy 1: Database-per-Tenant</h4>
              <p className="text-gray-700 mb-4 text-sm">
                In this strategy, we configure the <code>TenantManager</code> with TWO adapters: a Storage Adapter (for the master list) and a Database Adapter (to handle switching the active database for the user's data).
              </p>
              
              <CodeSnippet
                code={`import express from 'express';
import { MongoClient } from 'mongodb';
import { TenantManager } from '@node-tenant/tenant-core';
import { tenantMiddleware, subdomainResolver } from '@node-tenant/tenant-express';
// 1. Import BOTH the Storage (Control) and Database (Data) adapters
import { createMongoStorage } from '@node-tenant/tenant-storage-mongodb';
import { createMongoDBDatabaseAdapter } from '@node-tenant/tenant-mongodb';

const mongoClient = new MongoClient("mongodb://localhost:27017/");
await mongoClient.connect();

// 2. Setup Control Plane: The Master List
const storage = createMongoStorage(mongoClient.db('master_db'));

// 3. Setup Data Plane: The automatic database switcher
const dbAdapter = createMongoDBDatabaseAdapter({
  client: mongoClient,
  // If a tenant's slug is "acme", their database will be named "tenant_acme"
  dbPrefix: 'tenant_', 
});

// 4. Initialize Manager with BOTH adapters
const manager = new TenantManager({ storage, databaseAdapter: dbAdapter });

const app = express();
app.use(express.json());
app.use(tenantMiddleware({ manager, resolver: subdomainResolver() }));

// 5. In your routes, you can now safely ask the dbAdapter for the isolated database!
app.get('/api/orders', async (req, res) => {
  // It automatically returns the "tenant_acme" database based on the active request
  const db = await dbAdapter.switchTenant((req as any).tenant);
  const orders = await db.collection('orders').find({}).toArray();
  res.json(orders);
});

app.listen(3000);`}
              />

              <h4 className="font-semibold text-gray-800 mb-2 mt-8">Strategy 2: Shared Database (tenantId)</h4>
              <p className="text-gray-700 mb-4 text-sm">
                If you prefer to keep all tenant data in a single shared database, simply omit the database adapter entirely and manually filter by <code>tenantId</code> in your queries.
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

// Notice we only provide the storage adapter here!
const manager = new TenantManager({ storage });

const app = express();
app.use(express.json());
app.use(tenantMiddleware({ manager, resolver: subdomainResolver() }));

// Route handlers connect to the giant master database and filter manually using the active tenant's ID
app.get('/api/orders', async (req, res) => {
  const activeTenant = (req as any).tenant;
  // Always remember to include the tenantId filter!
  const orders = await masterDb.collection('orders').find({ tenantId: activeTenant.id }).toArray();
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
