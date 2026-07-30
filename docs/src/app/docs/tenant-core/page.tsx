"use client";
/* eslint-disable react/no-unescaped-entities */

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
                <strong>What is it?</strong> The <code>@node-tenant/tenant-core</code> package is the mandatory base dependency for all other modules in this ecosystem. It contains the central <code>TenantManager</code>.
              </p>
              <div className="bg-blue-50 border-l-4 border-blue-500 p-4 mb-4">
                <h4 className="font-bold text-blue-800 mb-1">Real-world Analogy</h4>
                <p className="text-sm text-blue-900">
                  Think of your server as a busy hotel. <code>tenant-core</code> is the Front Desk Receptionist. When a guest (a web request) walks in, the Receptionist checks their ID, finds their room key (tenant context), and makes sure they only go to their assigned room. Without the Receptionist, guests would wander into each other's rooms!
                </p>
              </div>
              <p className="text-gray-700 mb-4 leading-relaxed">
                It orchestrates how tenants are created, updated, and injected into the execution context using Node's native <code>AsyncLocalStorage</code>. 
              </p>
              <Alert type="tip">
                Every application using this ecosystem <strong>must</strong> install <code>tenant-core</code>. It acts as the central brain, connecting your HTTP frameworks (like <Link href="/docs/tenant-express" className="text-[#087ea4] hover:underline">tenant-express</Link>) to your databases (like <Link href="/docs/tenant-storage-prisma" className="text-[#087ea4] hover:underline">tenant-storage-prisma</Link>).
              </Alert>
            </section>

            <hr className="my-10 border-gray-100" />

            <section id="installation">
              <SectionHeading id="installation" icon={<Terminal className="text-[#087ea4] w-6 h-6" />}>
                Installation
              </SectionHeading>
              <p className="text-gray-700 mb-4">
                To get started, install the package using your favorite package manager. You will also need to install a storage adapter (e.g., Prisma or MongoDB) alongside it.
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
              <CodeSnippet code={installCmd("@node-tenant/tenant-core")} />
            </section>

            <hr className="my-10 border-gray-100" />

            <section id="detailed-setup">
              <SectionHeading id="detailed-setup" icon={<Box className="text-[#087ea4] w-6 h-6" />}>
                Detailed Setup Example
              </SectionHeading>
              <p className="text-gray-700 mb-4 leading-relaxed">
                <strong>How do you set it up?</strong> The <code>TenantManager</code> must be initialized with at least one "storage adapter". This adapter tells the manager exactly how to save your list of customers (tenants) to your database.
                Below is a complete example of how to start the engine and run code safely isolated for a specific customer.
              </p>
              
              <CodeSnippet
                code={`import { TenantManager, TenantContextManager } from '@node-tenant/tenant-core';
// We use Prisma in this example to save the tenant list
import { createPrismaStorage } from '@node-tenant/tenant-storage-prisma';
import { PrismaClient } from '@prisma/client';

const prismaClient = new PrismaClient();
const controlStorage = createPrismaStorage(prismaClient);

// 1. Initialize the central Tenant Manager (The Front Desk Receptionist)
const tenantManager = new TenantManager({
  storage: controlStorage,
  
  // (Optional) If you want all new customers to have these default settings:
  defaultConfig: {
    maxUsers: 100,
    features: ['basic_analytics']
  },
  
  // Highly recommended: Logs exactly who changed what, for security audits.
  auditEnabled: true 
});

async function bootstrap() {
  // 2. Create a new tenant (a new customer signing up for your app)
  const acmeTenant = await tenantManager.createTenant({
    name: 'Acme Corporation',
    slug: 'acme-corp',
    strategy: 'tenantId', // They will share a database with others
    status: 'active'
  });
  
  console.log('Successfully provisioned tenant:', acmeTenant.id);

  // 3. Manually running code "as" a specific customer.
  // This is very useful if you have background tasks (like sending a weekly email report)
  // that need to fetch data belonging only to Acme Corp.
  await tenantManager.runAsTenant(acmeTenant.id, async () => {
    
    // Everything executed inside this block is securely trapped in Acme's context!
    const activeContext = TenantContextManager.currentOrThrow();
    console.log('Current running context is:', activeContext.name); 
    
    // If you run database queries here using our ORM adapters, 
    // it will automatically only fetch Acme's data!
  });
}

bootstrap().catch(console.error);`}
              />
              <div className="bg-gray-50 border border-gray-200 rounded-lg p-4 mt-3 mb-8">
                <h4 className="font-bold text-gray-900 mb-2 flex items-center gap-2"><Code className="w-4 h-4"/> Line-by-Line Breakdown</h4>
                <ul className="list-disc pl-5 text-sm text-gray-700 space-y-1">
                  <li><strong>Line 10-18:</strong> We create the <code>TenantManager</code>. This should only be done once globally in your app.</li>
                  <li><strong>Line 22-27:</strong> We tell the manager to create a new customer in the database.</li>
                  <li><strong>Line 34:</strong> <code>runAsTenant</code> creates an invisible "sandbox" around the function block. Any code inside that block will automatically know it belongs to Acme.</li>
                </ul>
              </div>
            </section>

            <hr className="my-10 border-gray-100" />

            <section id="events">
              <SectionHeading id="events" icon={<Zap className="text-[#087ea4] w-6 h-6" />}>
                Events and Hooks
              </SectionHeading>
              <p className="text-gray-700 mb-4 leading-relaxed">
                <strong>What are events?</strong> <code>TenantManager</code> is an "EventEmitter". This means it can shout out loud when something important happens (e.g. "Hey everyone, a new tenant was just created!"). You can write code that "listens" for these shouts and reacts to them.
                <br/><br/>
                <strong>Why is this useful?</strong> It's perfect for connecting to third-party services. When a customer signs up, you can automatically tell Stripe to create a billing profile, or tell AWS to spin up a new server.
              </p>
              
              <CodeSnippet
                code={`// Listen for the 'tenant.created' shout
tenantManager.on('tenant.created', async (tenant) => {
  console.log(\`Provisioning billing pipeline for \${tenant.name}...\`);
  
  // Example: Automatically charge the customer via Stripe
  // await stripe.customers.create({ email: tenant.contactEmail });
});

// Listen for when a tenant's data changes
tenantManager.on('tenant.updated', async ({ previous, current }) => {
  // If their account was just suspended...
  if (previous.status === 'active' && current.status === 'suspended') {
    console.warn(\`Alert: Tenant \${current.name} was suspended. Stopping their services.\`);
  }
});

// Advanced: Listen for every time a web request enters a tenant's sandbox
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
