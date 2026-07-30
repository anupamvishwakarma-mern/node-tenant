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
  { id: "detailed-setup", label: "Detailed Setup Example" },
];

export default function TenantStoragePrismaPage() {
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
              <span className="text-gray-700 font-medium">tenant-storage-prisma</span>
            </nav>

            <div className="flex items-start gap-4 mb-8">
              <div className="w-12 h-12 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center shrink-0">
                <Database className="w-6 h-6 text-blue-600" />
              </div>
              <div>
                <h1 className="text-3xl font-bold text-gray-900 mb-2">Prisma Storage Adapter</h1>
                <p className="text-gray-600 leading-relaxed max-w-2xl">
                  A high-performance Control Plane storage layer powered entirely by Prisma ORM. Store and manage your tenants, domains, and organizations using your existing Prisma Client.
                </p>
              </div>
            </div>

            <div className="flex gap-3 mb-10">
              <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-mono font-semibold border bg-blue-50 border-blue-200 text-blue-700">
                <Package className="w-3 h-3" /> @node-tenant/tenant-storage-prisma
              </span>
            </div>

            <section id="overview">
              <SectionHeading id="overview" icon={<Info className="text-[#087ea4] w-6 h-6" />}>
                Overview
              </SectionHeading>
              <p className="text-gray-700 mb-4 leading-relaxed">
                <strong>What is the Control Plane?</strong> In a multi-tenant system, you have two types of data: the data belonging to your customers (like their user accounts or posts), and the "master list" of who your customers actually are. This master list is called the <em>Control Plane</em>. 
                <br/><br/>
                <strong>What does this package do?</strong> The central <code>TenantManager</code> needs to know how to save and read this master list. If you are using Prisma ORM to talk to your database, you install this adapter. It acts as a translator between the <code>TenantManager</code> and your Prisma Client.
              </p>
              <div className="bg-blue-50 border-l-4 border-blue-500 p-4 mb-4">
                <h4 className="font-bold text-blue-800 mb-1">Real-world Analogy</h4>
                <p className="text-sm text-blue-900">
                  Imagine the <code>TenantManager</code> is a librarian who needs to look up which person borrowed which book. But the librarian only speaks English, and the filing cabinet (your database) is written in Spanish. This <code>tenant-storage-prisma</code> adapter is the Translator standing between them!
                </p>
              </div>
              <Alert type="tip">
                This package does <strong>not</strong> secure your customers' data. It is only used for saving the list of customers themselves. For securing user data, see the <Link href="/docs/tenant-prisma" className="text-[#087ea4] hover:underline">tenant-prisma</Link> package.
              </Alert>
            </section>

            <hr className="my-10 border-gray-100" />

            <section id="installation">
              <SectionHeading id="installation" icon={<Terminal className="text-[#087ea4] w-6 h-6" />}>
                Installation
              </SectionHeading>
              <p className="text-gray-700 mb-4">
                Install this package alongside your existing Prisma setup. You must also have <code>@prisma/client</code> installed.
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
              <CodeSnippet code={installCmd("@node-tenant/tenant-storage-prisma")} />
            </section>

            <hr className="my-10 border-gray-100" />

            <section id="detailed-setup">
              <SectionHeading id="detailed-setup" icon={<Box className="text-[#087ea4] w-6 h-6" />}>
                Detailed Setup Example
              </SectionHeading>
              <p className="text-gray-700 mb-4 leading-relaxed">
                <strong>How to use it:</strong> You simply initialize your standard Prisma Client, pass it through the <code>createPrismaStorage</code> function, and hand the result to your <code>TenantManager</code>.
              </p>
              
              <CodeSnippet
                code={`import { PrismaClient } from '@prisma/client';
import { TenantManager } from '@node-tenant/tenant-core';
// Import the Prisma storage adapter
import { createPrismaStorage } from '@node-tenant/tenant-storage-prisma';

// 1. Initialize your normal Prisma Client
const prisma = new PrismaClient();

async function startServer() {
  await prisma.$connect();
  
  // 2. Wrap your Prisma client so the Manager can understand it
  const controlPlaneStorage = createPrismaStorage(prisma);

  // 3. Give it to the TenantManager
  const tenantManager = new TenantManager({
    storage: controlPlaneStorage,
  });

  // Test it out!
  // Behind the scenes, this will run: prisma.tenant.findMany()
  const allCustomers = await tenantManager.getAllTenants();
  console.log(\`You currently have \${allCustomers.length} customers.\`);
}

startServer().catch(console.error);`}
              />
              <div className="bg-gray-50 border border-gray-200 rounded-lg p-4 mt-3 mb-8">
                <h4 className="font-bold text-gray-900 mb-2 flex items-center gap-2"><Code className="w-4 h-4"/> Line-by-Line Breakdown</h4>
                <ul className="list-disc pl-5 text-sm text-gray-700 space-y-1">
                  <li><strong>Line 8:</strong> We create a standard <code>PrismaClient</code>. This connects to your database normally.</li>
                  <li><strong>Line 14:</strong> <code>createPrismaStorage</code> takes your client and wraps it in a standardized interface that the core system requires.</li>
                  <li><strong>Line 17:</strong> The <code>TenantManager</code> now knows how to save things to Prisma!</li>
                  <li><strong>Line 23:</strong> Because they are connected, asking the manager for tenants will automatically execute the correct Prisma SQL queries for you.</li>
                </ul>
              </div>
            </section>

          </main>
        </div>
      </div>
    </div>
  );
}
