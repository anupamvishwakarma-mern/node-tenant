"use client";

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
                To isolate data per request, your server must know <em>which</em> tenant is making the request. <code>@node-tenant/tenant-express</code> provides a middleware that extracts this information from the HTTP request (via headers or subdomains), validates it against the <code>TenantManager</code>, and sets up a secure execution boundary (via <code>AsyncLocalStorage</code>).
              </p>
              <Alert type="warning">
                This package relies heavily on <Link href="/docs/tenant-core" className="text-[#087ea4] hover:underline font-semibold">@node-tenant/tenant-core</Link>. You must pass an initialized <code>TenantManager</code> instance into the middleware.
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
              <CodeSnippet code={installCmd("@node-tenant/tenant-express")} />
            </section>

            <hr className="my-10 border-gray-100" />

            <section id="detailed-setup">
              <SectionHeading id="detailed-setup" icon={<Box className="text-[#087ea4] w-6 h-6" />}>
                Detailed Setup Example
              </SectionHeading>
              <p className="text-gray-700 mb-4 leading-relaxed">
                The most common pattern is to mount the <code>tenantMiddleware</code> globally across your API routes so that every endpoint implicitly runs within a secured tenant context.
              </p>
              
              <CodeSnippet
                code={`import express from 'express';
import { TenantManager, TenantContextManager } from '@node-tenant/tenant-core';
// Import the Express middleware and a resolver strategy
import { tenantMiddleware, headerResolver } from '@node-tenant/tenant-express';

// (Assuming storage is initialized here, e.g. Prisma or MongoDB)
const manager = new TenantManager({ storage });

const app = express();
app.use(express.json());

// 1. Inject the Tenant Middleware
// This will intercept all requests, look for the 'x-tenant-id' header,
// validate the tenant exists via the manager, and inject it into AsyncLocalStorage.
app.use(tenantMiddleware({
  manager,
  resolver: headerResolver('x-tenant-id'),
  // Optional: Reject requests that do not specify a tenant with a 400 error
  requireTenant: true 
}));

// 2. Build your routes
app.get('/api/profile', async (req, res) => {
  // Since the middleware is active, you can grab the current context safely!
  // No need to pass 'tenantId' manually down to your database queries.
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
            </section>

            <hr className="my-10 border-gray-100" />

            <section id="resolvers">
              <SectionHeading id="resolvers" icon={<Code className="text-[#087ea4] w-6 h-6" />}>
                Context Resolvers
              </SectionHeading>
              <p className="text-gray-700 mb-4 leading-relaxed">
                Resolvers tell the middleware <strong>where</strong> to look for the tenant identifier in the incoming HTTP request. We ship several built-in resolvers, but you can also write custom ones.
              </p>
              
              <div className="space-y-6">
                <div className="bg-gray-50 border border-gray-200 rounded-lg p-5">
                  <h4 className="font-semibold text-gray-900 mb-2">Header Resolver</h4>
                  <p className="text-sm text-gray-600 mb-4">Extracts the tenant ID from an HTTP header. Perfect for mobile apps or API-first SaaS platforms.</p>
                  <CodeSnippet code={`import { headerResolver } from '@node-tenant/tenant-express';\n\n// Extracts the tenant slug/id from the 'x-tenant-id' header\nconst resolver = headerResolver('x-tenant-id');`} />
                </div>

                <div className="bg-gray-50 border border-gray-200 rounded-lg p-5">
                  <h4 className="font-semibold text-gray-900 mb-2">Subdomain Resolver</h4>
                  <p className="text-sm text-gray-600 mb-4">Extracts the tenant ID from the host URL (e.g., <code>acme.myapp.com</code> resolves to <code>acme</code>). Ideal for web-based B2B platforms.</p>
                  <CodeSnippet code={`import { subdomainResolver } from '@node-tenant/tenant-express';\n\n// Extracts the first segment of the hostname as the tenant slug\nconst resolver = subdomainResolver();`} />
                </div>

                <div className="bg-gray-50 border border-gray-200 rounded-lg p-5">
                  <h4 className="font-semibold text-gray-900 mb-2">Chain Resolvers</h4>
                  <p className="text-sm text-gray-600 mb-4">Combine multiple resolvers! It will attempt each strategy in order until one succeeds.</p>
                  <CodeSnippet code={`import { chainResolvers, headerResolver, subdomainResolver } from '@node-tenant/tenant-express';\n\n// Checks headers first, if empty, falls back to checking the subdomain.\nconst resolver = chainResolvers([\n  headerResolver('x-tenant-id'),\n  subdomainResolver()\n]);`} />
                </div>
              </div>
            </section>

          </main>
        </div>
      </div>
    </div>
  );
}
