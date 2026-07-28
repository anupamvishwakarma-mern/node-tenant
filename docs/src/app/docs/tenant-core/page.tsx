"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Settings,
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
  Lightbulb,
  Zap
} from "lucide-react";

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

const Alert: React.FC<{ type: "note" | "tip" | "warning"; children: React.ReactNode; }> = ({ type, children }) => {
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

const SectionHeading: React.FC<{ id: string; level?: 2 | 3; icon?: React.ReactNode; children: React.ReactNode; }> = ({ id, level = 2, icon, children }) => {
  const Tag = level === 2 ? "h2" : "h3";
  const size = level === 2 ? "text-2xl font-bold mb-4" : "text-lg font-semibold mt-8 mb-3";
  return (
    <Tag id={id} className={`${size} flex items-center gap-2 scroll-mt-24`}>
      {icon}
      {children}
    </Tag>
  );
};

const toc = [
  { id: "overview", label: "Overview" },
  { id: "installation", label: "Installation" },
  { id: "detailed-setup", label: "Detailed Setup" },
  { id: "events", label: "Events and Hooks" },
];

export default function TenantCorePage() {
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
          </div>
        </div>
      </header>

      <div className="flex flex-1">
        <div className="docs-container flex w-full max-w-7xl mx-auto">
          {/* Left TOC sidebar */}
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

          {/* Main content */}
          <main className="docs-content flex-1 px-8 py-8 min-w-0">
            <nav className="flex items-center gap-2 text-sm text-gray-400 mb-6">
              <Link href="/docs" className="hover:text-[#087ea4] transition-colors">Docs</Link>
              <ChevronRight className="w-3 h-3" />
              <span className="text-gray-700 font-medium">tenant-core</span>
            </nav>

            <div className="flex items-start gap-4 mb-8">
              <div className="w-12 h-12 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center shrink-0">
                <Settings className="w-6 h-6 text-blue-600" />
              </div>
              <div>
                <h1 className="text-3xl font-bold text-gray-900 mb-2">Core Engine</h1>
                <p className="text-gray-600 leading-relaxed max-w-2xl">
                  The foundation of your multi-tenant architecture. <code>@node-tenant/tenant-core</code> manages tenant lifecycles, global state, and context propagation through your Node.js application.
                </p>
              </div>
            </div>

            <div className="flex gap-3 mb-10">
              <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-mono font-semibold border bg-blue-50 border-blue-200 text-blue-700">
                <Package className="w-3 h-3" /> @node-tenant/tenant-core
              </span>
            </div>

            <section id="overview">
              <SectionHeading id="overview" icon={<Info className="text-[#087ea4] w-6 h-6" />}>
                Overview
              </SectionHeading>
              <p className="text-gray-700 mb-4 leading-relaxed">
                The core package is the mandatory base dependency for all other <code>@node-tenant</code> modules. It provides the central <code>TenantManager</code> class, which orchestrates how tenants are created, updated, and injected into the execution context using native <code>AsyncLocalStorage</code>.
              </p>
              <Alert type="tip">
                Every application using this ecosystem must install <code>tenant-core</code>. It acts as the bridge connecting your HTTP frameworks (like <Link href="/docs/tenant-express" className="text-[#087ea4] hover:underline">tenant-express</Link>) to your storage adapters (like <Link href="/docs/tenant-storage-prisma" className="text-[#087ea4] hover:underline">tenant-storage-prisma</Link> or <Link href="/docs/tenant-storage-mongodb" className="text-[#087ea4] hover:underline">tenant-storage-mongodb</Link>).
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
              <CodeSnippet code={installCmd("@node-tenant/tenant-core")} />
            </section>

            <hr className="my-10 border-gray-100" />

            <section id="detailed-setup">
              <SectionHeading id="detailed-setup" icon={<Box className="text-[#087ea4] w-6 h-6" />}>
                Detailed Setup Example
              </SectionHeading>
              <p className="text-gray-700 mb-4 leading-relaxed">
                The <code>TenantManager</code> must be initialized with at least one storage adapter. This storage adapter controls where your master metadata (the list of all tenants) is saved. Below is a complete, long-form example demonstrating how to integrate the core manager into an application lifecycle, complete with database adapters and manual tenant operations.
              </p>
              
              <CodeSnippet
                code={`import { TenantManager, TenantContextManager } from '@node-tenant/tenant-core';
// Import a storage adapter (e.g. Prisma or MongoDB)
import { createPrismaStorage } from '@node-tenant/tenant-storage-prisma';
import { PrismaClient } from '@prisma/client';

const prismaClient = new PrismaClient();
const controlStorage = createPrismaStorage(prismaClient);

// 1. Initialize the central Tenant Manager
const tenantManager = new TenantManager({
  storage: controlStorage,
  // Optionally define global configurations for new tenants
  defaultConfig: {
    maxUsers: 100,
    features: ['basic_analytics']
  },
  auditEnabled: true // Logs mutations for security compliance
});

async function bootstrap() {
  // 2. Create a new tenant directly through the Core Manager
  const acmeTenant = await tenantManager.createTenant({
    name: 'Acme Corporation',
    slug: 'acme-corp',
    strategy: 'tenantId', // 'tenantId' (shared DB) or 'database' (isolated DB)
    status: 'active'
  });
  
  console.log('Successfully provisioned tenant:', acmeTenant.id);

  // 3. Running code in a specific tenant's context manually
  // This is highly useful for background jobs, CRONs, or seeding scripts!
  await tenantManager.runAsTenant(acmeTenant.id, async () => {
    // Everything executed inside this callback happens under Acme's context.
    const activeContext = TenantContextManager.currentOrThrow();
    
    console.log('Current running context is:', activeContext.name); // 'Acme Corporation'
    
    // If using ORM hooks (like tenant-prisma or tenant-mongoose), 
    // any database queries here will automatically append { tenantId: 'acme-corp' }!
  });
}

bootstrap().catch(console.error);`}
              />
            </section>

            <hr className="my-10 border-gray-100" />

            <section id="events">
              <SectionHeading id="events" icon={<Zap className="text-[#087ea4] w-6 h-6" />}>
                Events and Hooks
              </SectionHeading>
              <p className="text-gray-700 mb-4 leading-relaxed">
                <code>TenantManager</code> extends the native Node.js EventEmitter. You can hook into various lifecycle events to trigger external services (like Stripe billing, sending emails, or provisioning AWS resources) whenever a tenant is modified.
              </p>
              
              <CodeSnippet
                code={`// Triggered immediately after a tenant is successfully saved
tenantManager.on('tenant.created', async (tenant) => {
  console.log(\`Provisioning billing pipeline for \${tenant.name}...\`);
  // await stripe.customers.create({ email: tenant.contactEmail });
});

// Triggered when a tenant's status is changed (e.g. suspended or deleted)
tenantManager.on('tenant.updated', async ({ previous, current }) => {
  if (previous.status === 'active' && current.status === 'suspended') {
    console.warn(\`Alert: Tenant \${current.name} was suspended.\`);
  }
});

// Triggered when the AsyncLocalStorage context boundary switches
tenantManager.on('tenant.switched', ({ from, to }) => {
  console.debug(\`Context shifted from \${from?.name || 'SYSTEM'} to \${to.name}\`);
});`}
              />
            </section>

          </main>
        </div>
      </div>
    </div>
  );
}
