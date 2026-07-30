"use client";
/* eslint-disable react/no-unescaped-entities */

import React, { useState } from "react";
import Link from "next/link";
import {
  Server,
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
  { id: "resolvers", label: "Context Resolvers" },
];

export default function TenantExpressPage() {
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
              <span className="text-gray-700 font-medium">tenant-express</span>
            </nav>

            <div className="flex items-start gap-4 mb-8">
              <div className="w-12 h-12 rounded-xl bg-purple-50 border border-purple-100 flex items-center justify-center shrink-0">
                <Server className="w-6 h-6 text-purple-600" />
              </div>
              <div>
                <h1 className="text-3xl font-bold text-gray-900 mb-2">Express Integration</h1>
                <p className="text-gray-600 leading-relaxed max-w-2xl">
                  Middleware and context resolvers specifically built for Express.js applications. This package intercepts incoming HTTP requests, resolves the tenant, and injects the context for downstream routing.
                </p>
              </div>
            </div>

            <div className="flex gap-3 mb-10">
              <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-mono font-semibold border bg-purple-50 border-purple-200 text-purple-700">
                <Package className="w-3 h-3" /> @node-tenant/tenant-express
              </span>
            </div>

            <section id="overview">
              <SectionHeading id="overview" icon={<Info className="text-[#087ea4] w-6 h-6" />}>
                Overview
              </SectionHeading>
              <p className="text-gray-700 mb-4 leading-relaxed">
                <strong>What is a middleware?</strong> In Express.js, a middleware is a function that catches an incoming HTTP request from a user <em>before</em> it reaches your route code. 
                <br/><br/>
                <strong>Why do we need this?</strong> When a user visits your app, your server needs to figure out <em>which customer</em> they belong to so it doesn't accidentally show them someone else's data. <code>@node-tenant/tenant-express</code> provides a ready-made middleware that looks at the incoming request, figures out the customer, and securely locks them into their own sandbox (using AsyncLocalStorage) for the duration of that request.
              </p>
              <div className="bg-blue-50 border-l-4 border-blue-500 p-4 mb-4">
                <h4 className="font-bold text-blue-800 mb-1">Real-world Analogy</h4>
                <p className="text-sm text-blue-900">
                  Imagine your Express app is an exclusive nightclub. The <strong>Middleware</strong> is the Bouncer at the front door. He checks everyone's ID card (the Tenant ID), verifies they are on the guest list (checks the database using <code>TenantManager</code>), and hands them a specific colored wristband (the Tenant Context). Once inside, the bartenders (your route handlers) know exactly what drinks to serve them based on the wristband color.
                </p>
              </div>
              <Alert type="warning">
                This package relies heavily on <Link href="/docs/tenant-core" className="text-[#087ea4] hover:underline font-semibold">@node-tenant/tenant-core</Link>. You must initialize a <code>TenantManager</code> and give it to the middleware so the Bouncer has a guest list to check against!
              </Alert>
            </section>

            <hr className="my-10 border-gray-100" />

            <section id="installation">
              <SectionHeading id="installation" icon={<Terminal className="text-[#087ea4] w-6 h-6" />}>
                Installation
              </SectionHeading>
              <p className="text-gray-700 mb-4">
                Install this package in your Express.js project. You will also need <code>@node-tenant/tenant-core</code> if you haven't installed it already.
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
              <CodeSnippet code={installCmd("@node-tenant/tenant-express")} />
            </section>

            <hr className="my-10 border-gray-100" />

            <section id="detailed-setup">
              <SectionHeading id="detailed-setup" icon={<Box className="text-[#087ea4] w-6 h-6" />}>
                Detailed Setup Example
              </SectionHeading>
              <p className="text-gray-700 mb-4 leading-relaxed">
                <strong>How to use it:</strong> You add the <code>tenantMiddleware</code> to your Express app using <code>app.use()</code>. You should do this <em>before</em> you define any routes, so that every single route is protected.
              </p>
              
              <CodeSnippet
                code={`import express from 'express';
import { TenantManager, TenantContextManager } from '@node-tenant/tenant-core';
// Import the middleware and a "resolver" (explained below)
import { tenantMiddleware, headerResolver } from '@node-tenant/tenant-express';

// 1. Initialize the Core Manager (The guest list)
const manager = new TenantManager({ storage });

const app = express();
app.use(express.json());

// 2. Inject the Bouncer (The Tenant Middleware)
app.use(tenantMiddleware({
  manager,
  
  // We tell the middleware to look at the 'x-tenant-id' HTTP header sent by the frontend
  resolver: headerResolver('x-tenant-id'),
  
  // Optional: If someone visits without an ID, kick them out with a 400 Bad Request error.
  requireTenant: true 
}));

// 3. Build your secure routes
app.get('/api/profile', async (req, res) => {
  // We are completely safe here! The middleware guarantees that if this code is running,
  // the user has a valid tenant ID.
  
  // We can ask the global context for the active tenant's details:
  const activeTenant = TenantContextManager.currentOrThrow();
  
  res.json({
    message: \`Welcome to the \${activeTenant.name} workspace!\`,
    tenantId: activeTenant.id
  });
});

app.listen(3000, () => {
  console.log('Server running on port 3000');
});`}
              />
              <div className="bg-blue-50 border-l-4 border-blue-500 p-4 mt-3 mb-8">
                <h4 className="font-bold text-blue-800 mb-1">Common Mistake to Avoid</h4>
                <p className="text-sm text-blue-900">Do <strong>not</strong> put <code>tenantMiddleware</code> <em>after</em> your routes! Express runs code top-to-bottom. If you define <code>app.get('/api/profile')</code> before you call <code>app.use(tenantMiddleware)</code>, the profile route will be completely unprotected and anyone could steal data.</p>
              </div>
            </section>

            <hr className="my-10 border-gray-100" />

            <section id="resolvers">
              <SectionHeading id="resolvers" icon={<Code className="text-[#087ea4] w-6 h-6" />}>
                Context Resolvers
              </SectionHeading>
              <p className="text-gray-700 mb-4 leading-relaxed">
                <strong>What is a Resolver?</strong> The middleware needs to know <em>where</em> to find the customer's ID in the incoming HTTP request. Does it look at the website URL? Does it look at a secret header sent by a mobile app? A "Resolver" is a tiny helper function that tells the middleware exactly where to look.
              </p>
              
              <div className="space-y-6">
                <div className="bg-gray-50 border border-gray-200 rounded-lg p-5">
                  <h4 className="font-semibold text-[#087ea4] mb-2">1. Header Resolver</h4>
                  <p className="text-sm text-gray-700 mb-4"><strong>How it works:</strong> It extracts the tenant ID from an HTTP header. <br/><strong>When to use it:</strong> Perfect if you are building an API that will be used by mobile apps (iOS/Android) or external developers.</p>
                  <CodeSnippet code={`import { headerResolver } from '@node-tenant/tenant-express';

// It will look for a header named 'x-tenant-id'
const resolver = headerResolver('x-tenant-id');`} />
                </div>

                <div className="bg-gray-50 border border-gray-200 rounded-lg p-5">
                  <h4 className="font-semibold text-[#087ea4] mb-2">2. Subdomain Resolver</h4>
                  <p className="text-sm text-gray-700 mb-4"><strong>How it works:</strong> It extracts the tenant ID from the website's URL prefix (e.g., if a user visits <code>https://acme.myapp.com</code>, it resolves to <code>acme</code>). <br/><strong>When to use it:</strong> Ideal for standard B2B SaaS applications where every customer gets their own subdomain.</p>
                  <CodeSnippet code={`import { subdomainResolver } from '@node-tenant/tenant-express';

// Extracts the first segment of the hostname as the tenant slug
const resolver = subdomainResolver();`} />
                </div>

                <div className="bg-gray-50 border border-gray-200 rounded-lg p-5">
                  <h4 className="font-semibold text-[#087ea4] mb-2">3. Chain Resolvers</h4>
                  <p className="text-sm text-gray-700 mb-4"><strong>How it works:</strong> It lets you combine multiple resolvers together! It will try the first one, and if it fails to find an ID, it will try the next one. <br/><strong>When to use it:</strong> If your backend serves BOTH a website (using subdomains) AND a mobile app (using headers).</p>
                  <CodeSnippet code={`import { chainResolvers, headerResolver, subdomainResolver } from '@node-tenant/tenant-express';

// Checks headers first. If empty, falls back to checking the subdomain.
const resolver = chainResolvers([
  headerResolver('x-tenant-id'),
  subdomainResolver()
]);`} />
                </div>
              </div>
            </section>

          </main>
        </div>
      </div>
    </div>
  );
}
