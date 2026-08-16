"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import {
  Search,
  Copy,
  Check,
  Code,
  Layers,
  Database,
  GitBranch,
  Network,
  Share2,
  Terminal,
  ExternalLink,
  BookOpen,
  ArrowRight,
  ShieldCheck,
  Server,
  Home,
  Cpu,
  Menu,
  X,
} from "lucide-react";
import Image from "next/image";

interface CodeSnippetProps {
  code: string;
}

const CodeSnippet: React.FC<CodeSnippetProps> = ({ code }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Basic syntax highlighter helper
  const highlightCode = (rawCode: string) => {
    return rawCode.split("\n").map((line, idx) => {
      // Highlight comments
      if (line.trim().startsWith("//")) {
        return <span key={idx} className="hl-comment">{line}{"\n"}</span>;
      }

      // Keywords
      let content: React.ReactNode = line;
      const keywords = ["import", "from", "const", "await", "async", "function", "export", "class", "new", "return", "type", "interface", "extends", "true", "false", "default", "switch", "case"];

      // Split line into tokens for basic highlighting
      const parts = line.split(/(\s+|=|\{|\}|\(|\)|\.|;|,)/);
      const highlightedParts = parts.map((part, pIdx) => {
        if (keywords.includes(part)) {
          return <span key={pIdx} className="hl-keyword">{part}</span>;
        }
        if (part.startsWith('"') && part.endsWith('"')) {
          return <span key={pIdx} className="hl-string">{part}</span>;
        }
        if (part.startsWith("'") && part.endsWith("'")) {
          return <span key={pIdx} className="hl-string">{part}</span>;
        }
        if (/^\d+$/.test(part)) {
          return <span key={pIdx} className="hl-number">{part}</span>;
        }
        return part;
      });

      return <span key={idx}>{highlightedParts}{"\n"}</span>;
    });
  };

  return (
    <div className="relative group my-4">
      <button
        onClick={handleCopy}
        className="absolute right-3 top-3 p-1.5 rounded border border-gray-200 bg-white text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition-colors"
        title="Copy code"
      >
        {copied ? <Check className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4" />}
      </button>
      <pre>
        <code>{highlightCode(code)}</code>
      </pre>
    </div>
  );
};

export default function DocsPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [packageManager, setPackageManager] = useState<"pnpm" | "npm" | "yarn">("pnpm");
  const [orm, setOrm] = useState<"prisma" | "mongoose" | "typeorm" | "sequelize">("prisma");
  const [strategy, setStrategy] = useState<"tenantId" | "schema" | "database">("tenantId");
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const sections = useMemo(() => [
    {
      id: "quickstart",
      title: "Quick Start Guide",
      icon: Terminal,
      category: "Getting Started",
      content: (
        <div>
          <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
            <Terminal className="text-[#087ea4] w-6 h-6" /> Quick Start Guide
          </h2>

          {/* 1. Introduction */}
          <div className="mb-6 text-gray-700">
            <h3 className="text-xl font-bold mb-2">Introduction</h3>
            <p className="mb-2"><strong>What is it?</strong> <code>@node-tenant/tenant</code> is a comprehensive multi-tenant framework for Node.js. Multi-tenancy is a software architecture where a single instance of a software application serves multiple customers (called "tenants").</p>
            <p className="mb-2"><strong>Why do we need it?</strong> If you are building a SaaS (Software as a Service) application, you need to make sure Customer A cannot see Customer B's data. Instead of building complex permissions from scratch, this framework isolates data automatically at the database level.</p>
            <p className="mb-2"><strong>Where is it used?</strong> B2B platforms, SaaS dashboards, white-label products, and any system where user data belongs to distinct organizational boundaries.</p>
          </div>

          {/* Real-world Analogy */}
          <div className="bg-blue-50 border-l-4 border-[#087ea4] p-4 mb-6">
            <h4 className="font-bold text-[#087ea4] flex items-center gap-2 mb-1"><Home className="w-4 h-4" /> Real-world Analogy</h4>
            <p className="text-sm text-gray-700">Imagine an apartment building. The building itself (the foundation, the plumbing, the electricity) is your <strong>application</strong>. Each individual apartment is a <strong>tenant</strong>. All apartments share the same building infrastructure, but every tenant has their own key, and they cannot enter someone else's apartment. This framework is the "lock and key" system for your database.</p>
          </div>

          {/* 2. Prerequisites */}
          <div className="mb-6">
            <h3 className="text-lg font-bold mb-2">Prerequisites</h3>
            <ul className="list-disc pl-5 text-gray-700 space-y-1">
              <li>Basic knowledge of Node.js and building APIs.</li>
              <li>Familiarity with an HTTP framework like Express or Next.js.</li>
              <li>Basic understanding of databases and ORMs (like Prisma, TypeORM, or Mongoose).</li>
            </ul>
          </div>

          <h3 className="text-lg font-bold mt-6 mb-2">1. Installation</h3>
          <p className="mb-3 text-gray-700">To get started, you need to install a few packages. Our framework is highly modular, meaning you only install what you actually use. Select your preferred package manager:</p>

          <div className="flex border-b border-gray-200 mb-4 bg-gray-50 p-1 rounded-t-lg">
            {(["pnpm", "npm", "yarn"] as const).map((pm) => (
              <button
                key={pm}
                onClick={() => setPackageManager(pm)}
                className={`px-4 py-2 text-sm font-medium rounded-md transition-all ${packageManager === pm
                  ? "bg-white shadow-sm text-[#087ea4] border-b-2 border-[#087ea4]"
                  : "text-gray-500 hover:text-gray-800"
                  }`}
              >
                {pm}
              </button>
            ))}
          </div>

          {packageManager === "pnpm" && (
            <CodeSnippet code={`# Install the core engine (required for everything)
pnpm add @node-tenant/tenant-core

# Install the Express framework adapter (so we can intercept HTTP requests)
pnpm add @node-tenant/tenant-express

# Install the Prisma storage adapter (tells the system where to save tenant lists)
pnpm add @node-tenant/tenant-storage-prisma

# Install the Prisma ORM adapter (automatically filters database queries)
pnpm add @node-tenant/tenant-prisma`} />
          )}
          {packageManager === "npm" && (
            <CodeSnippet code={`# Install the core engine (required for everything)
npm install @node-tenant/tenant-core

# Install the Express framework adapter (so we can intercept HTTP requests)
npm install @node-tenant/tenant-express

# Install the Prisma storage adapter (tells the system where to save tenant lists)
npm install @node-tenant/tenant-storage-prisma

# Install the Prisma ORM adapter (automatically filters database queries)
npm install @node-tenant/tenant-prisma`} />
          )}
          {packageManager === "yarn" && (
            <CodeSnippet code={`# Install the core engine (required for everything)
yarn add @node-tenant/tenant-core

# Install the Express framework adapter (so we can intercept HTTP requests)
yarn add @node-tenant/tenant-express

# Install the Prisma storage adapter (tells the system where to save tenant lists)
yarn add @node-tenant/tenant-storage-prisma

# Install the Prisma ORM adapter (automatically filters database queries)
yarn add @node-tenant/tenant-prisma`} />
          )}

          <h3 className="text-lg font-bold mt-8 mb-2">2. Simple Integration Example</h3>
          <p className="mb-3 text-gray-700">
            Below is a quick setup utilizing Express and Prisma. This code sets up a server that automatically identifies which customer is making a request based on the URL they visit.
          </p>
          <CodeSnippet code={`import express from 'express';
import { PrismaClient } from '@prisma/client';
import { TenantManager } from '@node-tenant/tenant-core';
import { tenantMiddleware, subdomainResolver } from '@node-tenant/tenant-express';
import { createPrismaStorage } from '@node-tenant/tenant-storage-prisma';
import { useTenantPrisma } from '@node-tenant/tenant-prisma';

// 1. Initialize Database & Storage
const prisma = new PrismaClient();
const storage = createPrismaStorage(prisma);
const manager = new TenantManager({ storage });

// 2. Initialize Express App
const app = express();
app.use(express.json());

// 3. Register Tenant Middleware
// Resolves tenant from subdomain: customer1.myapp.com -> tenant slug "customer1"
app.use(tenantMiddleware({ manager, resolver: subdomainResolver(storage) }));

// 4. Create Protected Route
app.get('/api/users', async (req, res) => {
  // 5. Fetch Data
  const db = useTenantPrisma(prisma);
  const users = await db.user.findMany(); 
  res.json(users);
});

app.listen(3000, () => console.log('Server is running on port 3000'));`} />

          {/* Code Explanation */}
          <div className="mt-4 mb-8">
            <h4 className="font-bold text-gray-900 mb-3 flex items-center gap-2"><Code className="w-4 h-4" /> Line-by-Line Explanation</h4>
            <div className="space-y-3 text-sm text-gray-700">
              <p><strong>Step 1:</strong> We initialize the standard Prisma Client. Then, we pass it to <code>createPrismaStorage</code>, which tells our Tenant Manager to save the list of customers in our Prisma database.</p>
              <p><strong>Step 3:</strong> <code>tenantMiddleware</code> is a function that runs on every HTTP request. <code>subdomainResolver</code> looks at the URL (e.g., <code>acme.myapp.com</code>) and extracts "acme". It then fetches the tenant data for "acme" from the database and saves it in a hidden memory space called <em>AsyncLocalStorage</em> for the duration of the request.</p>
              <p><strong>Step 5:</strong> Inside the route, we don't use the standard <code>prisma</code> client. We use <code>useTenantPrisma(prisma)</code>. Because the middleware saved "acme" in memory, this wrapped client automatically adds <code>WHERE tenantId = 'acme'</code> to the database query! You don't have to manually filter data ever again.</p>
            </div>
          </div>

          {/* Best Practices */}
          <div className="bg-gray-50 border border-gray-200 rounded-lg p-4 mb-6">
            <h4 className="font-bold text-gray-900 flex items-center gap-2 mb-2"><ShieldCheck className="w-4 h-4 text-green-600" /> Best Practices for Beginners</h4>
            <ul className="list-disc pl-5 text-sm text-gray-700 space-y-1">
              <li><strong>Always use the scoped client:</strong> Once you set this up, never use the raw <code>PrismaClient</code> inside your routes. Always use the scoped <code>useTenantPrisma</code> client to ensure data doesn't leak.</li>
              <li><strong>Environment Variables:</strong> Ensure your <code>DATABASE_URL</code> is properly configured in a <code>.env</code> file before running this code.</li>
            </ul>
          </div>

          <h3 className="text-lg font-bold mt-6 mb-2">Summary</h3>
          <ul className="list-disc pl-5 text-gray-700 space-y-1">
            <li>The framework uses middleware to detect who is making the request (e.g., via subdomains).</li>
            <li>It saves this context globally for that specific request.</li>
            <li>Database adapters read this context and automatically filter queries to keep data secure.</li>
          </ul>
        </div>
      ),
    },
    {
      id: "packages-directory",
      title: "Packages Directory",
      icon: Layers,
      category: "Getting Started",
      content: (
        <div>
          <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
            <Layers className="text-[#087ea4] w-6 h-6" /> Packages Directory
          </h2>
          <p className="mb-6 text-gray-700">
            The <code>@node-tenant/*</code> ecosystem is split into <strong>21 modular packages</strong>.
            <strong>Why split it into so many packages?</strong> Because you shouldn't have to install MongoDB code if you're only using PostgreSQL. By keeping packages modular, your application remains lightweight and fast. Choose only the adapters and modules that you need for your specific technology stack.
          </p>

          <div className="space-y-12">
            {/* Category 1 */}
            <div className="border-b border-gray-100 pb-8">
              <h3 className="text-xl font-bold text-[#087ea4] flex items-center gap-2 mb-2">
                <Layers className="w-5 h-5" /> 1. Core & Workflows
              </h3>
              <p className="text-sm text-gray-700 mb-4">
                <strong>What is it?</strong> These packages form the brain of the multi-tenant system. They handle the creation of tenants, grouping tenants together, and managing the security permissions.
                <br /><br />
                <strong>When to use:</strong> You will <strong>always</strong> need <code>tenant-core</code>. You only need the others if your app has complex organizational hierarchies (like a parent company with multiple sub-companies).
              </p>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                <div className="border border-gray-200 rounded-lg p-4 bg-gray-50">
                  <Link href="/docs/tenant-core" className="hover:opacity-80 transition-opacity block">
                    <h4 className="font-semibold text-sm text-[#087ea4] hover:underline flex items-center gap-1">@node-tenant/tenant-core <ExternalLink className="w-3.5 h-3.5" /></h4>
                  </Link>
                  <p className="text-xs text-gray-600 mt-1">The mandatory core engine. It manages the context memory and permissions.</p>
                </div>
                {/* 
                <div className="border border-gray-200 rounded-lg p-4 bg-gray-50">
                  <h4 className="font-semibold text-sm text-gray-900">@node-tenant/tenant-organizations</h4>
                  <p className="text-xs text-gray-600 mt-1">Organize and group multiple tenants under a parent organization (e.g., Franchises).</p>
                </div>
                <div className="border border-gray-200 rounded-lg p-4 bg-gray-50">
                  <h4 className="font-semibold text-sm text-gray-900">@node-tenant/tenant-relations</h4>
                  <p className="text-xs text-gray-600 mt-1">Allows independent tenants to securely share specific data with one another.</p>
                </div>
                */}
              </div>
            </div>

            {/* Category 2 */}
            <div className="border-b border-gray-100 pb-8">
              <h3 className="text-xl font-bold text-[#087ea4] flex items-center gap-2 mb-2">
                <Code className="w-5 h-5" /> 2. ORM Scoping Adapters
              </h3>
              <p className="text-sm text-gray-700 mb-4">
                <strong>What is it?</strong> An ORM (Object-Relational Mapper) like Prisma or TypeORM helps you write database queries using JavaScript instead of raw SQL. These adapters intercept your JavaScript queries and automatically attach the active customer's ID to them.
                <br /><br />
                <strong>Why do we need it?</strong> To prevent developers from accidentally forgetting to add <code>WHERE tenantId = ...</code> and leaking data.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-4">
                {/*
                <div className="border border-gray-200 rounded-lg p-4 bg-gray-50">
                  <h4 className="font-semibold text-sm text-gray-900">@node-tenant/tenant-prisma</h4>
                  <p className="text-xs text-gray-600 mt-1">Automatic query scoping proxy for Prisma Client.</p>
                </div>
                */}
                <div className="border border-gray-200 rounded-lg p-4 bg-gray-50">
                  <Link href="/docs/tenant-mongoose" className="hover:opacity-80 transition-opacity block">
                    <h4 className="font-semibold text-sm text-[#087ea4] hover:underline flex items-center gap-1">@node-tenant/tenant-mongoose <ExternalLink className="w-3.5 h-3.5" /></h4>
                  </Link>
                  {/* <h4 className="font-semibold text-sm text-gray-900">@node-tenant/tenant-mongoose</h4> */}
                  <p className="text-xs text-gray-600 mt-1">Global query scoping plugin for Mongoose models.</p>
                </div>
                {/*
                <div className="border border-gray-200 rounded-lg p-4 bg-gray-50">
                  <h4 className="font-semibold text-sm text-gray-900">@node-tenant/tenant-typeorm</h4>
                  <p className="text-xs text-gray-600 mt-1">Scoped repository and connection wrapper for TypeORM.</p>
                </div>
                <div className="border border-gray-200 rounded-lg p-4 bg-gray-50">
                  <h4 className="font-semibold text-sm text-gray-900">@node-tenant/tenant-sequelize</h4>
                  <p className="text-xs text-gray-600 mt-1">Automatic scopes and query hooks for Sequelize.</p>
                </div>
                */}
              </div>
            </div>

            {/* Category 3 */}
            <div className="border-b border-gray-100 pb-8">
              <h3 className="text-xl font-bold text-[#087ea4] flex items-center gap-2 mb-2">
                <Database className="w-5 h-5" /> 3. Storage Adapters (Control Layer)
              </h3>
              <p className="text-sm text-gray-700 mb-4">
                <strong>What is it?</strong> Your system needs a place to save the list of all your customers (tenants), their custom domain names, and their status (active/suspended). This is called the "Control Layer". These adapters tell the framework exactly which database technology to use for storing this list.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-4">
                <div className="border border-gray-200 rounded-lg p-4 bg-gray-50">
                  <Link href="/docs/tenant-storage-prisma" className="hover:opacity-80 transition-opacity block">
                    <h4 className="font-semibold text-xs text-[#087ea4] hover:underline flex items-center gap-1">@node-tenant/tenant-storage-prisma <ExternalLink className="w-3 h-3" /></h4>
                  </Link>
                  <p className="text-[11px] text-gray-600 mt-1">Store tenant metadata using Prisma.</p>
                </div>
                <div className="border border-gray-200 rounded-lg p-4 bg-gray-50">
                  <Link href="/docs/tenant-storage-mongodb" className="hover:opacity-80 transition-opacity block">
                    <h4 className="font-semibold text-xs text-[#087ea4] hover:underline flex items-center gap-1">@node-tenant/tenant-storage-mongodb <ExternalLink className="w-3 h-3" /></h4>
                  </Link>
                  <p className="text-[11px] text-gray-600 mt-1">Store tenant metadata in MongoDB collections.</p>
                </div>
                {/*
                <div className="border border-gray-200 rounded-lg p-4 bg-gray-50">
                  <h4 className="font-semibold text-xs text-gray-900">@node-tenant/tenant-storage-typeorm</h4>
                  <p className="text-[11px] text-gray-600 mt-1">Store tenant metadata via TypeORM entities.</p>
                </div>
                <div className="border border-gray-200 rounded-lg p-4 bg-gray-50">
                  <h4 className="font-semibold text-xs text-gray-900">@node-tenant/tenant-storage-sequelize</h4>
                  <p className="text-[11px] text-gray-600 mt-1">Store tenant metadata via Sequelize models.</p>
                </div>
                */}
              </div>
            </div>

            {/* Category 4 */}
            <div className="border-b border-gray-100 pb-8">
              <h3 className="text-xl font-bold text-[#087ea4] flex items-center gap-2 mb-2">
                <Server className="w-5 h-5" /> 4. Database Adapters (Resource Provisioning)
              </h3>
              <p className="text-sm text-gray-700 mb-4">
                <strong>What is it?</strong> If you are using advanced isolation strategies (like giving every customer their own physical database), the framework needs to know how to actually create those databases on your server. These adapters send raw SQL or MongoDB commands to create, delete, and migrate these physical databases.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-4">
                <div className="border border-gray-200 rounded-lg p-4 bg-gray-50">
                  <Link href="/docs/tenant-postgres" className="hover:opacity-80 transition-opacity block">
                    <h4 className="font-semibold text-sm text-[#087ea4] hover:underline flex items-center gap-1">@node-tenant/tenant-postgres <ExternalLink className="w-3.5 h-3.5" /></h4>
                  </Link>
                  <p className="text-xs text-gray-600 mt-1">Executes Postgres `CREATE SCHEMA` commands.</p>
                </div>
                {/*
                <div className="border border-gray-200 rounded-lg p-4 bg-gray-50">
                  <h4 className="font-semibold text-sm text-gray-900">@node-tenant/tenant-mysql</h4>
                  <p className="text-xs text-gray-600 mt-1">Executes MySQL `CREATE DATABASE` commands.</p>
                </div>
                */}
                
                <div className="border border-gray-200 rounded-lg p-4 bg-gray-50">
                  <Link href="/docs/mongo-tenant" className="hover:opacity-80 transition-opacity block">
                    <h4 className="font-semibold text-sm text-[#087ea4] hover:underline flex items-center gap-1">@node-tenant/tenant-mongodb <ExternalLink className="w-3.5 h-3.5" /></h4>
                  </Link>
                  <p className="text-xs text-gray-600 mt-1">Manages MongoDB connection switching.</p>
                </div>
                {/*
                <div className="border border-gray-200 rounded-lg p-4 bg-gray-50">
                  <h4 className="font-semibold text-sm text-gray-900">@node-tenant/tenant-sqlserver</h4>
                  <p className="text-xs text-gray-600 mt-1">Adapter for Microsoft SQL Server provisioning.</p>
                </div>
                */}
              </div>
            </div>

            {/* Category 5 */}
            <div>
              <h3 className="text-xl font-bold text-[#087ea4] flex items-center gap-2 mb-2">
                <Network className="w-5 h-5" /> 5. Framework Adapters (Context Middlewares)
              </h3>
              <p className="text-sm text-gray-700 mb-4">
                <strong>What is it?</strong> Your Node.js server needs to catch incoming HTTP requests, look at the URL or headers, figure out which customer is visiting, and pass that information to the Core Engine. These packages provide ready-made "middlewares" (interceptors) for your specific server framework.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-4">
                <div className="border border-gray-200 rounded-lg p-4 bg-gray-50">
                  <Link href="/docs/tenant-express" className="hover:opacity-80 transition-opacity block">
                    <h4 className="font-semibold text-sm text-[#087ea4] hover:underline flex items-center gap-1">@node-tenant/tenant-express <ExternalLink className="w-3.5 h-3.5" /></h4>
                  </Link>
                  <p className="text-xs text-gray-600 mt-1">Express.js middlewares and context bindings.</p>
                </div>
                {/*
                <div className="border border-gray-200 rounded-lg p-4 bg-gray-50">
                  <h4 className="font-semibold text-sm text-gray-900">@node-tenant/tenant-fastify</h4>
                  <p className="text-xs text-gray-600 mt-1">Fastify plugin and request hooks integration.</p>
                </div>
                <div className="border border-gray-200 rounded-lg p-4 bg-gray-50">
                  <h4 className="font-semibold text-sm text-gray-900">@node-tenant/tenant-next</h4>
                  <p className="text-xs text-gray-600 mt-1">Next.js Edge middleware and Server Actions support.</p>
                </div>
                <div className="border border-gray-200 rounded-lg p-4 bg-gray-50">
                  <h4 className="font-semibold text-sm text-gray-900">@node-tenant/tenant-nestjs</h4>
                  <p className="text-xs text-gray-600 mt-1">NestJS module, injectable services, and decorators.</p>
                </div>
                */}
              </div>
            </div>

            {/* Category 6 
            <div>
              <h3 className="text-xl font-bold text-[#087ea4] flex items-center gap-2 mb-2">
                <Terminal className="w-5 h-5" /> 6. CLI & Utilities
              </h3>
              <p className="text-sm text-gray-700 mb-4">
                <strong>What is it?</strong> Developer tools that run in your terminal. They help you run massive updates across all your tenant databases at once, and provide AI integrations that are inherently safe from data leaks.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                <div className="border border-gray-200 rounded-lg p-4 bg-gray-50">
                  <h4 className="font-semibold text-sm text-gray-900">@node-tenant/tenant-cli</h4>
                  <p className="text-xs text-gray-600 mt-1">Command-line interface to automate testing, migrating, and seeding databases.</p>
                </div>
                <div className="border border-gray-200 rounded-lg p-4 bg-gray-50">
                  <h4 className="font-semibold text-sm text-gray-900">@node-tenant/tenant-ai</h4>
                  <p className="text-xs text-gray-600 mt-1">Plugin to build tenant-aware, data-isolated AI chatbots and summarizers.</p>
                </div>
              </div>
            </div>
            */}

          </div>
        </div>
      ),
    },
    {
      id: "core-concepts",
      title: "Core Concepts",
      icon: BookOpen,
      category: "Architecture",
      content: (
        <div>
          <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
            <BookOpen className="text-[#087ea4] w-6 h-6" /> Core Concepts
          </h2>
          <p className="mb-6 text-gray-700">
            Understanding the core elements of <code>@node-tenant/*</code> helps you build robust architectures. The platform splits tenant resolution (figuring out who the customer is), lifecycle orchestration (creating/deleting customers), and data isolation (keeping data secure) into completely separate modules.
          </p>

          <h3 className="text-xl font-semibold mt-6 mb-2">1. TenantManager</h3>
          <p className="mb-3 text-gray-700">
            <strong>What is it?</strong> The <code>TenantManager</code> is the "brain" of your multi-tenant system. It is the central object that knows how to create, update, retrieve, and delete tenants.
            <br /><br />
            <strong>Why do we need it?</strong> Instead of writing manual database queries to find a tenant's configuration, you ask the <code>TenantManager</code>. It wraps your storage adapters and triggers automated events (like provisioning a new database schema when a new tenant signs up).
          </p>
          <CodeSnippet code={`import { TenantManager } from '@node-tenant/tenant-core';
import { createPrismaStorage } from '@node-tenant/tenant-storage-prisma';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const storage = createPrismaStorage(prisma);

// We initialize the manager globally once.
const manager = new TenantManager({
  storage,
  auditEnabled: true // Logs every tenant creation, update, and deletion securely.
});

// Create a new tenant dynamically
const newTenant = await manager.createTenant({
  name: 'Acme Corp',
  slug: 'acme',
  strategy: 'tenantId', // They will share a database
  status: 'active',
  config: { plan: 'premium' } // Custom JSON data
});`} />
          <div className="bg-gray-50 border border-gray-200 rounded-lg p-4 mt-3 mb-8">
            <h4 className="font-bold text-gray-900 mb-2 flex items-center gap-2"><Code className="w-4 h-4" /> Code Breakdown</h4>
            <ul className="list-disc pl-5 text-sm text-gray-700 space-y-1">
              <li><code>createPrismaStorage</code> tells the manager exactly how to save tenant metadata. Here we use Prisma.</li>
              <li><code>manager.createTenant</code> handles the entire lifecycle. If this tenant required a physical database (<code>strategy: 'database'</code>), this function would automatically tell your SQL server to create a new database.</li>
            </ul>
          </div>

          <h3 className="text-xl font-semibold mt-8 mb-2">2. TenantContext & AsyncLocalStorage</h3>
          <p className="mb-3 text-gray-700">
            <strong>What is it?</strong> A hidden "backpack" of memory that Node.js carries around during a single HTTP request. We put the active tenant inside this backpack.
            <br /><br />
            <strong>Why do we need it?</strong> Without this, you would have to pass a <code>tenantId</code> variable down through 15 layers of functions just to save a database record. With <code>AsyncLocalStorage</code>, the tenant ID is globally available anywhere in your code, but completely isolated from other simultaneous requests.
          </p>
          <CodeSnippet code={`import { TenantContextManager } from '@node-tenant/tenant-core';

// Retrieve the currently active tenant context anywhere in your app:
const context = TenantContextManager.current();
console.log(context.slug); // e.g., 'acme'

// Or intentionally run a block of code AS a specific tenant:
await manager.runAsTenant('acme', async () => {
  const currentCtx = TenantContextManager.currentOrThrow();
  // All database queries or business logic inside this callback 
  // automatically run under the 'acme' context.
});`} />
          <div className="bg-blue-50 border-l-4 border-blue-500 p-4 mt-3 mb-8">
            <h4 className="font-bold text-blue-800 mb-1">Common Mistake to Avoid</h4>
            <p className="text-sm text-blue-900">Beginners often try to save the active tenant in a global variable (e.g., <code>global.activeTenant = "acme"</code>). <strong>Never do this!</strong> Node.js handles multiple requests simultaneously. If you use a standard global variable, Customer B might overwrite Customer A's variable while their request is processing, causing Customer B to see Customer A's private data. Always use <code>TenantContextManager</code> which uses safe AsyncLocalStorage.</p>
          </div>

          <h3 className="text-xl font-semibold mt-8 mb-2">3. Events System</h3>
          <p className="mb-3 text-gray-700">
            <strong>What is it?</strong> An event emitter. You can listen for things happening in your system (like a tenant being created) and trigger custom code.
            <br /><br />
            <strong>Where is it used?</strong> Useful for sending welcome emails automatically when a tenant is created, or firing a webhook to an external billing provider (like Stripe).
          </p>
          <CodeSnippet code={`// Subscribe to the 'tenant.created' event
manager.on('tenant.created', async (tenant) => {
  console.log(\`Tenant \${tenant.name} was successfully created!\`);
  // Example: await stripe.customers.create({ email: tenant.config.email });
});

// Subscribe to context switches (useful for advanced debugging)
manager.on('tenant.switched', ({ from, to }) => {
  console.log(\`Context switched from \${from?.slug} to \${to.slug}\`);
});`} />
        </div>
      ),
    },
    {
      id: "strategies",
      title: "Multi-Tenancy Strategies",
      icon: Database,
      category: "Architecture",
      content: (
        <div>
          <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
            <Database className="text-[#087ea4] w-6 h-6" /> Multi-Tenancy Strategies
          </h2>
          <p className="mb-4 text-gray-700">
            <strong>What is it?</strong> A "strategy" defines how data is physically stored in your database.
            <br /><br />
            <strong>Why do we need it?</strong> Different businesses have different security requirements. A small startup might want to put all customers in a single database to save money. A healthcare app might be legally required to put every customer in their own separate database.
          </p>

          <div className="grid grid-cols-3 border border-gray-200 rounded-lg overflow-hidden bg-gray-50 mb-6">
            {(["tenantId", "schema", "database"] as const).map((strat) => (
              <button
                key={strat}
                onClick={() => setStrategy(strat)}
                className={`py-3 text-center text-sm font-semibold border-r last:border-0 border-gray-200 transition-all ${strategy === strat
                  ? "bg-white text-[#087ea4]"
                  : "text-gray-500 hover:text-gray-800"
                  }`}
              >
                {strat === "tenantId" ? "tenantId (Shared DB)" : strat === "schema" ? "schema (Shared DB, Multi-Schema)" : "database (Dedicated DB)"}
              </button>
            ))}
          </div>

          {strategy === "tenantId" && (
            <div>
              <h3 className="text-lg font-semibold text-[#087ea4] mb-2">tenantId — Shared Database</h3>
              <p className="mb-4 text-gray-700">
                <strong>How it works:</strong> All tenants share the exact same database tables. Isolation is achieved logically by adding a <code>tenant_id</code> column to every single table, and automatically filtering every query (e.g., <code>WHERE tenant_id = 'acme'</code>).
              </p>
              <div className="bg-gray-100 p-4 rounded-lg mb-4">
                <h4 className="font-semibold text-xs text-gray-500 uppercase tracking-wider mb-2">Example Database Table Setup</h4>
                <table className="w-full text-sm text-left text-gray-600 bg-white shadow-sm rounded">
                  <thead>
                    <tr className="border-b border-gray-300">
                      <th className="py-2 px-3">ID</th>
                      <th className="px-3">tenant_id</th>
                      <th className="px-3">Name</th>
                      <th className="px-3">Email</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-b border-gray-200">
                      <td className="py-2 px-3">1</td>
                      <td className="font-mono text-[#087ea4] px-3">tenant_acme</td>
                      <td className="px-3">Alice</td>
                      <td className="px-3">alice@acme.com</td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3">2</td>
                      <td className="font-mono text-[#087ea4] px-3">tenant_globex</td>
                      <td className="px-3">Bob</td>
                      <td className="px-3">bob@globex.com</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <CodeSnippet code={`import { TenantManager } from '@node-tenant/tenant-core';

// 1. Configure the manager to default to 'tenantId'
const manager = new TenantManager({
  storage,
  defaultStrategy: 'tenantId'
});

// 2. Create the tenant
await manager.createTenant({
  name: 'Acme Corp',
  slug: 'acme',
  strategy: 'tenantId'
});

// Result: No new databases or schemas are created. 
// Instead, subsequent ORM queries will automatically inject:
// WHERE tenant_id = 'acme'
`} />
              <div className="bg-blue-50 border-l-4 border-blue-500 p-4 mb-4">
                <h4 className="font-bold text-blue-800 mb-1">Pros and Cons</h4>
                <ul className="list-disc pl-5 text-sm text-blue-900 space-y-1">
                  <li><strong>Pros:</strong> Very cheap to host. Extremely easy to run database migrations (you only run them once).</li>
                  <li><strong>Cons:</strong> "Noisy neighbor" problem (if one customer runs a huge query, it slows down the database for everyone). Highest risk of accidental data leaks if you forget a WHERE clause.</li>
                </ul>
              </div>
              <div className="alert alert-tip">
                <strong>Best For:</strong> Small-to-medium SaaS applications where infrastructure simplicity and low hosting costs are top priorities.
              </div>
            </div>
          )}

          {strategy === "schema" && (
            <div>
              <h3 className="text-lg font-semibold text-[#087ea4] mb-2">schema — Schema-per-Tenant</h3>
              <p className="mb-4 text-gray-700">
                <strong>How it works:</strong> Tenants share the same database server, but get isolated schemas (e.g. PostgreSQL schemas). The ORM switches schemas by altering search paths before running queries.
              </p>
              <CodeSnippet code={`// Database Schema Mapping:
// public.tenants       <- Central control data (list of customers)
// acme.users           <- Customer Acme's isolated 'users' table
// globex.users         <- Customer Globex's isolated 'users' table

import { TenantManager } from '@node-tenant/tenant-core';
// Import the Postgres adapter to provision schemas automatically
import { createPostgresDatabaseAdapter } from '@node-tenant/tenant-postgres';

// 1. Initialize the manager with the Postgres adapter
const manager = new TenantManager({
  storage,
  databaseAdapter: createPostgresDatabaseAdapter(pool),
  defaultStrategy: 'schema'
});

// 2. Create the tenant
await manager.createTenant({
  name: 'Acme Corp',
  slug: 'acme',
  strategy: 'schema'
});

// Result: The manager executes \`CREATE SCHEMA IF NOT EXISTS "acme"\`.
// Subsequent queries run with \`SET search_path TO "acme"\`.
`} />
              <div className="bg-blue-50 border-l-4 border-blue-500 p-4 mb-4 mt-4">
                <h4 className="font-bold text-blue-800 mb-1">Pros and Cons</h4>
                <ul className="list-disc pl-5 text-sm text-blue-900 space-y-1">
                  <li><strong>Pros:</strong> Data is completely physically isolated in the database, meaning zero risk of forgetting a WHERE clause. Still uses only one database connection pool.</li>
                  <li><strong>Cons:</strong> You have to run database migrations N times (once for every schema). Backup/Restore of a single tenant is slightly complex.</li>
                </ul>
              </div>
              <div className="alert alert-note">
                <strong>Best For:</strong> B2B Applications that require logical schema separation and compliance guarantees, but want to keep hosting costs reasonable.
              </div>
            </div>
          )}

          {strategy === "database" && (
            <div>
              <h3 className="text-lg font-semibold text-[#087ea4] mb-2">database — Database-per-Tenant</h3>
              <p className="mb-4 text-gray-700">
                <strong>How it works:</strong> The ultimate level of isolation. Every tenant receives their own dedicated database instance. The application dynamically switches connections based on the tenant context.
              </p>
              <CodeSnippet code={`// Database Connection Mapping:
// tenant_control_db    <- Holds overall registry mapping
// tenant_acme_db       <- Physical isolated DB on Server A
// tenant_globex_db     <- Physical isolated DB on Server B

import { TenantManager } from '@node-tenant/tenant-core';
import { createPostgresDatabaseAdapter } from '@node-tenant/tenant-postgres';

// 1. Initialize the manager with the Postgres adapter
const manager = new TenantManager({
  storage,
  databaseAdapter: createPostgresDatabaseAdapter(adminPool),
  defaultStrategy: 'database'
});

// 2. Create the tenant
await manager.createTenant({
  name: 'Acme Corp',
  slug: 'acme',
  strategy: 'database'
});

// Result: The manager executes \`CREATE DATABASE "tenant_acme"\`.
// The application must dynamically switch connection pools 
// based on the incoming request context.
`} />
              <div className="bg-blue-50 border-l-4 border-blue-500 p-4 mb-4 mt-4">
                <h4 className="font-bold text-blue-800 mb-1">Pros and Cons</h4>
                <ul className="list-disc pl-5 text-sm text-blue-900 space-y-1">
                  <li><strong>Pros:</strong> Maximum security. Easy to backup or restore a single tenant. You can scale heavy tenants by moving their database to a stronger server.</li>
                  <li><strong>Cons:</strong> Extremely expensive to host. Managing connection pools for 1000+ databases is very difficult.</li>
                </ul>
              </div>
              <div className="alert alert-warning">
                <strong>Best For:</strong> High-ticket enterprise customers, financial or healthcare institutions (HIPAA) with strict data security compliance requiring completely physical separation.
              </div>
            </div>
          )}
        </div>
      ),
    },
    {
      id: "orm",
      title: "ORM Integrations",
      icon: Code,
      category: "Database Scoping",
      content: (
        <div>
          <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
            <Code className="text-[#087ea4] w-6 h-6" /> ORM Scoping & Adapters
          </h2>
          <p className="mb-4 text-gray-700">
            Our query scoping adapters intercept database calls to filter queries by tenant ID or adjust search schemas automatically.
          </p>

          <div className="flex border-b border-gray-200 mb-6 bg-gray-50 p-1 rounded-t-lg">
            {(["prisma", "mongoose"] as const).map((o) => (
              <button
                key={o}
                onClick={() => setOrm(o)}
                className={`px-4 py-2 text-sm font-semibold rounded-md transition-all ${orm === o
                  ? "bg-white shadow-sm text-[#087ea4] border-b-2 border-[#087ea4]"
                  : "text-gray-500 hover:text-gray-800"
                  }`}
              >
                {o.charAt(0).toUpperCase() + o.slice(1)}
              </button>
            ))}
          </div>

          {orm === "prisma" && (
            <div>
              <h3 className="text-lg font-semibold mb-2">Prisma Scoping</h3>
              <p className="mb-3 text-gray-600">
                Using <code>useTenantPrisma(prisma)</code> wraps the client in a proxy that automatically attaches filters for the <code>tenantId</code> strategy or sets the database schema for the <code>schema</code> strategy.
              </p>
              <CodeSnippet code={`import { PrismaClient } from '@prisma/client';
import { useTenantPrisma } from '@node-tenant/tenant-prisma';

const prisma = new PrismaClient();

// In your route handler or controller:
const db = useTenantPrisma(prisma);

// Will only fetch users belonging to the active tenant context
const users = await db.user.findMany(); 

// Automatically links the created user to the active tenant
const newUser = await db.user.create({
  data: { name: 'Sophia', email: 'sophia@example.com' }
});`} />
            </div>
          )}

          {orm === "mongoose" && (
            <div>
              <h3 className="text-lg font-semibold mb-2">Mongoose / MongoDB Scoping</h3>
              <p className="mb-3 text-gray-600">
                The Mongoose adapter automatically registers a plugin that intercepts <code>find</code>, <code>findOne</code>, and write methods, binding queries to the active tenant ID.
              </p>
              <CodeSnippet code={`import mongoose from 'mongoose';
import { tenantMongoosePlugin } from '@node-tenant/tenant-mongoose';

const UserSchema = new mongoose.Schema({
  name: String,
  email: String,
  tenantId: { type: String, required: true }
});

// Register the auto-scoping plugin
UserSchema.plugin(tenantMongoosePlugin);

const User = mongoose.model('User', UserSchema);

// Queries are scoped automatically in active requests
const activeUsers = await User.find(); // Injects: { tenantId: activeContextId }`} />
            </div>
          )}

          {/* {orm === "typeorm" && (
            <div>
              <h3 className="text-lg font-semibold mb-2">TypeORM Scoping</h3>
              <p className="mb-3 text-gray-600">
                TypeORM scoping uses a custom repository wrapper or subscriber that injects query filters on execution.
              </p>
              <CodeSnippet code={`import { getTenantRepository } from '@node-tenant/tenant-typeorm';
import { User } from './entities/User.js';

// Resolves a repository scoped to the active tenant context
const userRepository = getTenantRepository(User);

const tenantUsers = await userRepository.find(); // filtered automatically`} />
            </div>
          )}

          {orm === "sequelize" && (
            <div>
              <h3 className="text-lg font-semibold mb-2">Sequelize Scoping</h3>
              <p className="mb-3 text-gray-600">
                Sequelize scoping automatically configures scopes across models, ensuring that query hooks apply tenant filters before execution.
              </p>
              <CodeSnippet code={`import { getTenantModel } from '@node-tenant/tenant-sequelize';
import { User } from './models/User.js';

// Retrieve the scoped model
const ScopedUser = getTenantModel(User);
const users = await ScopedUser.findAll();`} />
            </div>
          )} */}
        </div>
      ),
    },
    {
      id: "frameworks",
      title: "Framework Middlewares",
      icon: Server,
      category: "HTTP Request Scoping",
      content: (
        <div>
          <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
            <Server className="text-[#087ea4] w-6 h-6" /> Framework Integration
          </h2>
          <p className="mb-4 text-gray-700">
            Automatically resolve the active tenant from request headers, subdomains, query parameters, or JWT payloads and run the request handlers in context.
          </p>

          <h3 className="text-lg font-semibold mt-4 mb-2">Express Integration</h3>
          <CodeSnippet code={`import express from 'express';
import { TenantManager } from '@node-tenant/tenant-core';
import { tenantMiddleware, headerResolver } from '@node-tenant/tenant-express';

const app = express();
const manager = new TenantManager({ storage });

// Scopes request contexts using the 'x-tenant-id' request header
app.use(tenantMiddleware({
  manager,
  resolver: headerResolver('x-tenant-id')
}));`} />

          <h3 className="text-lg font-semibold mt-6 mb-2">Next.js Integration</h3>
          <p className="mb-3 text-gray-600">
            Use the Next.js middleware to resolve the active tenant before routing requests or executing API handlers.
          </p>
          <CodeSnippet code={`// middleware.ts
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { withTenant, subdomainResolver } from '@node-tenant/tenant-next';

export default withTenant({
  resolver: subdomainResolver(),
  onSuccess: (req, context) => {
    return NextResponse.next();
  }
});`} />
        </div>
      ),
    },
    {
      id: "advanced",
      title: "Advanced Workflows",
      icon: GitBranch,
      category: "Advanced Features",
      content: (
        <div>
          <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
            <GitBranch className="text-[#087ea4] w-6 h-6" /> Advanced Multi-Tenant Workflows
          </h2>
          <p className="mb-4 text-gray-700">
            Go beyond simple database isolation. Support parent organizations, tenant-to-tenant collaborations, and direct item sharing.
          </p>

          <h3 className="text-xl font-semibold mt-6 mb-2">1. Organizations</h3>
          <p className="mb-3 text-gray-600">
            Group multiple tenants under a single parent organization (e.g. Hireflow Corp having tenants for USA, UK, and India).
          </p>
          <CodeSnippet code={`import { OrganizationManager } from '@node-tenant/tenant-organizations';

const orgManager = new OrganizationManager(manager);

// Create organization with an initial tenant
const { organization, tenant } = await orgManager.createWithTenant({
  orgName: 'Hireflow Corp',
  orgSlug: 'hireflow',
  tenantName: 'Hireflow USA',
  tenantSlug: 'hireflow-usa',
  strategy: 'tenantId'
});`} />

          <h3 className="text-xl font-semibold mt-6 mb-2">2. Relationships</h3>
          <p className="mb-3 text-gray-600">
            Enable partnerships or collaborations between independent tenants, letting them bridge workflows.
          </p>
          <CodeSnippet code={`import { TenantRelationshipManager } from '@node-tenant/tenant-relations';

const relManager = new TenantRelationshipManager(manager);

// Establish a bidirectional partnership relationship
await relManager.createBidirectional(tenantAId, tenantBId, 'partner', {
  purpose: 'Shared candidate pipeline'
});

// Check if tenantA is linked to tenantB as a partner
const isLinked = await relManager.hasRelationship(tenantAId, tenantBId, 'partner');`} />

          <h3 className="text-xl font-semibold mt-6 mb-2">3. Resource Sharing</h3>
          <p className="mb-3 text-gray-600">
            Share records (e.g. candidate profiles, job postings) securely across tenants with read or write permissions.
          </p>
          <CodeSnippet code={`// Share a resource (e.g. a candidate profile)
await manager.shareResource({
  resourceType: 'Candidate',
  resourceId: 'cand_93019',
  ownerTenantId: tenantAId,
  targetTenantId: tenantBId,
  permission: 'read'
});`} />
        </div>
      ),
    },
    {
      id: "workflows-and-connections",
      title: "Workflows & Connections",
      icon: Network,
      category: "Architecture",
      content: (
        <div>
          <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
            <Network className="text-[#087ea4] w-6 h-6" /> Tenant Workflows & Connections
          </h2>
          <p className="mb-4 text-gray-700">
            Learn how the request lifecycle flows in context, how to bridge isolated tenants together, and when to use different tenant configurations.
          </p>

          <h3 className="text-xl font-semibold mt-6 mb-2">1. The Request Lifecycle Workflow</h3>
          <p className="mb-3 text-gray-600">
            When an HTTP request is made to your multi-tenant backend, the platform processes it in 5 sequential steps:
          </p>
          <div className="border border-gray-200 rounded-lg p-4 bg-gray-50 space-y-4 mb-6">
            <div className="flex gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#087ea4] text-xs font-semibold text-white">1</span>
              <div>
                <h4 className="font-semibold text-sm text-gray-900">Tenant Detection</h4>
                <p className="text-xs text-gray-600">The HTTP middleware inspects incoming indicators (subdomains, custom headers, query params, or JWT metadata) to identify the requesting tenant's slug.</p>
              </div>
            </div>
            <div className="flex gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#087ea4] text-xs font-semibold text-white">2</span>
              <div>
                <h4 className="font-semibold text-sm text-gray-900">Context Initialization</h4>
                <p className="text-xs text-gray-600">The resolved tenant's details (ID, slug, database strategy, and config) are bound to a thread-safe execution context using Node.js's <code>AsyncLocalStorage</code>.</p>
              </div>
            </div>
            <div className="flex gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#087ea4] text-xs font-semibold text-white">3</span>
              <div>
                <h4 className="font-semibold text-sm text-gray-900">Database Connection Routing</h4>
                <p className="text-xs text-gray-600">For <code>schema</code> or <code>database</code> strategies, the database adapter switches connection pools or changes schema search paths automatically before query execution.</p>
              </div>
            </div>
            <div className="flex gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#087ea4] text-xs font-semibold text-white">4</span>
              <div>
                <h4 className="font-semibold text-sm text-gray-900">Query Auto-Scoping</h4>
                <p className="text-xs text-gray-600">The ORM layer (e.g. Prisma proxy or Mongoose plugin) intercepts query calls to attach tenant filtering (e.g., automatically appending <code>WHERE tenant_id = current_tenant</code>).</p>
              </div>
            </div>
            <div className="flex gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#087ea4] text-xs font-semibold text-white">5</span>
              <div>
                <h4 className="font-semibold text-sm text-gray-900">Response & Teardown</h4>
                <p className="text-xs text-gray-600">The request completes, sends data back to the client, and the context automatically cleanses itself to prevent data leaking into subsequent calls.</p>
              </div>
            </div>
          </div>

          <h3 className="text-xl font-semibold mt-6 mb-2">2. Inter-Tenant Connections (Setup & Sharing)</h3>
          <p className="mb-3 text-gray-600">
            In many enterprise applications, tenants need to collaborate. You can connect tenants by defining relationships and configuring sharing policies:
          </p>
          <CodeSnippet code={`import { TenantRelationshipManager } from '@node-tenant/tenant-relations';
import { TenantManager } from '@node-tenant/tenant-core';

const manager = new TenantManager({ storage });
const relManager = new TenantRelationshipManager(manager);

// 1. Connect tenants during onboarding or setup:
await relManager.createBidirectional(
  'tenant-id-acme-usa', 
  'tenant-id-acme-uk', 
  'collaboration', 
  { connectedAt: new Date() }
);

// 2. Share a specific record (e.g., a candidate profile) across connected tenants:
const share = await manager.shareResource({
  resourceType: 'Candidate',
  resourceId: 'cand_84920',
  ownerTenantId: 'tenant-id-acme-usa',
  targetTenantId: 'tenant-id-acme-uk',
  permission: 'read'
});

// 3. The target tenant can query shared resources dynamically:
const sharedShares = await manager.getShares({
  targetTenantId: 'tenant-id-acme-uk',
  resourceType: 'Candidate'
});`} />

          <h3 className="text-xl font-semibold mt-6 mb-2">3. Concrete Use Cases of Tenants</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-3">
            <div className="border border-gray-200 rounded-lg p-4 bg-gray-50">
              <h4 className="font-semibold text-[#087ea4] text-sm">B2B SaaS Portals</h4>
              <p className="text-xs text-gray-600 mt-1">
                Each corporate client acts as an isolated tenant. Data is locked down entirely so employee data, messaging, and projects are strictly inaccessible to other companies.
              </p>
            </div>
            <div className="border border-gray-200 rounded-lg p-4 bg-gray-50">
              <h4 className="font-semibold text-[#087ea4] text-sm">Franchises & Regions</h4>
              <p className="text-xs text-gray-600 mt-1">
                A brand has local stores or regional hubs (e.g., Europe, USA). Each store acts as a tenant to manage local inventory and staff independently, grouped under a parent organization.
              </p>
            </div>
            <div className="border border-gray-200 rounded-lg p-4 bg-gray-50">
              <h4 className="font-semibold text-[#417e38] text-sm">Supply Chains</h4>
              <p className="text-xs text-gray-600 mt-1">
                Vendors, logistics companies, and resellers run as tenants. They form relationships (partner connections) to exchange invoices, order logs, or tracking statuses.
              </p>
            </div>
            <div className="border border-gray-200 rounded-lg p-4 bg-gray-50">
              <h4 className="font-semibold text-[#417e38] text-sm">Clinical Networks</h4>
              <p className="text-xs text-gray-600 mt-1">
                Individual hospitals or clinics function as isolated tenants. Patient records are fully secure, but clinics can build a peer connection to transfer patient records during an emergency.
              </p>
            </div>
          </div>
        </div>
      ),
    },
  ], [packageManager, orm, strategy]);

  const filteredSections = useMemo(() => {
    if (!searchQuery) return sections;
    const query = searchQuery.toLowerCase();
    return sections.filter(
      (sec) =>
        sec.title.toLowerCase().includes(query) ||
        sec.category.toLowerCase().includes(query)
    );
  }, [searchQuery, sections]);

  return (
    <div className="min-h-screen flex flex-col font-sans">
      {/* Top Banner Header */}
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
            <Link
              href="/"
              className="flex items-center gap-1 text-sm font-semibold text-gray-600 hover:text-[#087ea4] transition-colors"
            >
              <Home className="w-4 h-4" /> Home
            </Link>
            <a
              href="https://github.com"
              target="_blank"
              rel="noreferrer"
              className="hidden sm:flex items-center gap-1.5 text-sm font-semibold text-gray-600 hover:text-gray-900 transition-colors"
            >
              GitHub <ExternalLink className="w-3.5 h-3.5" />
            </a>

            <button
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className="p-2 rounded-md md:hidden hover:bg-gray-100 text-gray-600 hover:text-gray-900 focus:outline-none"
              aria-label="Toggle menu"
            >
              {isMobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Menu Drawer Overlay */}
      {isMobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden bg-black/30 backdrop-blur-sm"
          onClick={() => setIsMobileMenuOpen(false)}
        >
          <aside
            className="fixed inset-y-0 left-0 w-72 bg-white p-6 shadow-2xl overflow-y-auto flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header inside drawer */}
            <div className="flex items-center justify-between border-b border-gray-100 pb-4 mb-6">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded bg-[#087ea4] text-white font-bold text-sm">
                  NT
                </div>
                <span className="font-bold text-sm text-gray-900">Navigation Menu</span>
              </div>
              <button
                onClick={() => setIsMobileMenuOpen(false)}
                className="p-1 rounded hover:bg-gray-100 text-gray-500 hover:text-gray-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Search box inside drawer */}
            <div className="relative mb-6">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
              <input
                type="text"
                placeholder="Filter topics..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-md border border-gray-200 bg-white py-2 pl-9 pr-4 text-sm text-gray-900 placeholder-gray-400 focus:border-[#087ea4] focus:outline-none"
              />
            </div>

            {/* Sidebar navigation links */}
            <nav className="space-y-6 flex-1">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-2">Getting Started</h4>
                <ul className="space-y-1">
                  {filteredSections
                    .filter((s) => s.category === "Getting Started")
                    .map((s) => (
                      <li key={s.id}>
                        <a
                          href={`#${s.id}`}
                          onClick={() => setIsMobileMenuOpen(false)}
                          className="flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 hover:text-gray-900 transition-all"
                        >
                          <s.icon className="w-4 h-4 text-[#087ea4]" />
                          {s.title}
                        </a>
                      </li>
                    ))}
                </ul>
              </div>

              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-2">Architecture</h4>
                <ul className="space-y-1">
                  {filteredSections
                    .filter((s) => s.category === "Architecture")
                    .map((s) => (
                      <li key={s.id}>
                        <a
                          href={`#${s.id}`}
                          onClick={() => setIsMobileMenuOpen(false)}
                          className="flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 hover:text-gray-900 transition-all"
                        >
                          <s.icon className="w-4 h-4 text-[#087ea4]" />
                          {s.title}
                        </a>
                      </li>
                    ))}
                </ul>
              </div>

              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-2">Integrations</h4>
                <ul className="space-y-1">
                  {filteredSections
                    .filter((s) => s.category === "Database Scoping" || s.category === "HTTP Request Scoping")
                    .map((s) => (
                      <li key={s.id}>
                        <a
                          href={`#${s.id}`}
                          onClick={() => setIsMobileMenuOpen(false)}
                          className="flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 hover:text-gray-900 transition-all"
                        >
                          <s.icon className="w-4 h-4 text-[#087ea4]" />
                          {s.title}
                        </a>
                      </li>
                    ))}
                </ul>
              </div>

              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-2">Advanced</h4>
                <ul className="space-y-1">
                  {filteredSections
                    .filter((s) => s.category === "Advanced Features")
                    .map((s) => (
                      <li key={s.id}>
                        <a
                          href={`#${s.id}`}
                          onClick={() => setIsMobileMenuOpen(false)}
                          className="flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 hover:text-gray-900 transition-all"
                        >
                          <s.icon className="w-4 h-4 text-[#087ea4]" />
                          {s.title}
                        </a>
                      </li>
                    ))}
                </ul>
              </div>
            </nav>
          </aside>
        </div>
      )}

      {/* Hero section */}
      <div className="bg-[#e6f6fc] border-b border-gray-200 py-12 px-6">
        <div className="mx-auto max-w-7xl">
          <h1 className="text-4xl font-extrabold tracking-tight text-gray-900 sm:text-5xl">
            Documentation Portal
          </h1>
          <p className="mt-3 max-w-3xl text-lg text-gray-600">
            Comprehensive developer reference, package mappings, database schemas, and advanced multi-tenant workflow guides.
          </p>
        </div>
      </div>

      {/* Main layout */}
      <div className="mx-auto flex w-full max-w-7xl flex-1 px-6">
        {/* Navigation Sidebar */}
        <aside className="hidden md:block w-72 shrink-0 border-r border-gray-200 pr-6 py-8 sticky top-16 h-[calc(100vh-4rem)] overflow-y-auto">
          {/* Search box */}
          <div className="relative mb-6">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
            <input
              type="text"
              placeholder="Filter topics..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-md border border-gray-200 bg-white py-2 pl-9 pr-4 text-sm text-gray-900 placeholder-gray-400 focus:border-[#087ea4] focus:outline-none"
            />
          </div>

          <nav className="space-y-6">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-2">Getting Started</h4>
              <ul className="space-y-1">
                {filteredSections
                  .filter((s) => s.category === "Getting Started")
                  .map((s) => (
                    <li key={s.id}>
                      <a
                        href={`#${s.id}`}
                        className="flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 hover:text-gray-900 transition-all"
                      >
                        <s.icon className="w-4 h-4 text-[#087ea4]" />
                        {s.title}
                      </a>
                    </li>
                  ))}
              </ul>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-2">Architecture</h4>
              <ul className="space-y-1">
                {filteredSections
                  .filter((s) => s.category === "Architecture")
                  .map((s) => (
                    <li key={s.id}>
                      <a
                        href={`#${s.id}`}
                        className="flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 hover:text-gray-900 transition-all"
                      >
                        <s.icon className="w-4 h-4 text-[#087ea4]" />
                        {s.title}
                      </a>
                    </li>
                  ))}
              </ul>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-2">Integrations</h4>
              <ul className="space-y-1">
                {filteredSections
                  .filter((s) => s.category === "Database Scoping" || s.category === "HTTP Request Scoping")
                  .map((s) => (
                    <li key={s.id}>
                      <a
                        href={`#${s.id}`}
                        className="flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 hover:text-gray-900 transition-all"
                      >
                        <s.icon className="w-4 h-4 text-[#087ea4]" />
                        {s.title}
                      </a>
                    </li>
                  ))}
              </ul>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-2">Advanced</h4>
              <ul className="space-y-1">
                {filteredSections
                  .filter((s) => s.category === "Advanced Features")
                  .map((s) => (
                    <li key={s.id}>
                      <a
                        href={`#${s.id}`}
                        className="flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 hover:text-gray-900 transition-all"
                      >
                        <s.icon className="w-4 h-4 text-[#087ea4]" />
                        {s.title}
                      </a>
                    </li>
                  ))}
              </ul>
            </div>
          </nav>
        </aside>

        {/* Content Panel */}
        <main className="flex-1 min-w-0 py-8 md:pl-10">
          <div className="space-y-12">
            {filteredSections.map((sec) => (
              <section key={sec.id} id={sec.id} className="scroll-mt-4 border-b border-gray-100 pb-10 last:border-0">
                {sec.content}
              </section>
            ))}

            {filteredSections.length === 0 && (
              <div className="text-center py-12">
                <Search className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                <h3 className="text-lg font-bold text-gray-700">No results found</h3>
                <p className="text-gray-500 text-sm">Try searching for other terms like "Prisma", "Express", or "Context"</p>
              </div>
            )}
          </div>
        </main>
      </div>

      {/* Footer */}
      <footer className="border-t border-gray-200 bg-gray-50 py-8">
        <div className="mx-auto max-w-7xl px-6 text-center text-sm text-gray-500">
          <p>© 2026 @node-tenant. Built under MIT License.</p>
        </div>
      </footer>
    </div>
  );
}
