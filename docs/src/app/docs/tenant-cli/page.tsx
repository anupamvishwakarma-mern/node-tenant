"use client";
/* eslint-disable react/no-unescaped-entities */

import React, { useState, useEffect } from 'react';
import {
  Terminal,
  Copy,
  Check,
  ChevronRight,
  ArrowLeft,
  Package,
  Zap,
  Shield,
  Code,
  BookOpen,
  Settings,
  Play,
  Trash2,
  RefreshCw,
  Share2,
  Users,
  ArrowRight,
  Lightbulb,
  AlertCircle,
  Info,
  List,
  Plus,
  Edit,
  Database,
  GitBranch,
  Home,
  ExternalLink
} from 'lucide-react';
import Link from 'next/link';

// --- Reusable Components ---

const CodeSnippet: React.FC<{ code: string }> = ({ code }) => {
  const [copied, setCopied] = useState(false);
  const handleCopy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  const highlightCode = (raw: string) =>
    raw.split('\n').map((line, idx) => {
      if (line.trim().startsWith('//') || line.trim().startsWith('#'))
        return <span key={idx} className="hl-comment">{line}{'\n'}</span>;
      const keywords = ['import','from','const','let','await','async','function','export','class','new','return','type','interface','extends','true','false','default','switch','case','if','else','try','catch','throw'];
      const parts = line.split(/(\s+|=|\{|\}|\(|\)|\.|;|,|<|>)/);
      const highlighted = parts.map((part, pIdx) => {
        if (keywords.includes(part)) return <span key={pIdx} className="hl-keyword">{part}</span>;
        if ((part.startsWith('"') && part.endsWith('"')) || (part.startsWith("'") && part.endsWith("'"))) return <span key={pIdx} className="hl-string">{part}</span>;
        if (/^\d+$/.test(part)) return <span key={pIdx} className="hl-number">{part}</span>;
        return part;
      });
      return <span key={idx}>{highlighted}{'\n'}</span>;
    });
  return (
    <div className="relative group my-4">
      <button onClick={handleCopy} className="absolute right-3 top-3 z-10 p-1.5 rounded border border-gray-200 bg-white text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition-colors" title="Copy code">
        {copied ? <Check className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4" />}
      </button>
      <pre className="bg-gray-50 border border-gray-200 rounded-lg p-4 overflow-x-auto text-sm font-mono text-gray-900"><code>{highlightCode(code)}</code></pre>
    </div>
  );
};

const Alert: React.FC<{ type?: 'note' | 'tip' | 'warning'; title?: string; children: React.ReactNode }> = ({ type = 'note', title, children }) => {
  const styles = {
    note: 'bg-blue-50 border-l-4 border-[#087ea4] text-blue-800',
    tip: 'bg-green-50 border-l-4 border-[#417e38] text-green-800',
    warning: 'bg-amber-50 border-l-4 border-amber-500 text-amber-800',
  };

  const icons = {
    note: <Info className="w-5 h-5 text-[#087ea4]" />,
    tip: <Lightbulb className="w-5 h-5 text-[#417e38]" />,
    warning: <AlertCircle className="w-5 h-5 text-amber-500" />,
  };

  const defaultTitles = {
    note: 'Note',
    tip: 'Tip',
    warning: 'Warning',
  };

  return (
    <div className={`my-6 p-4 rounded-r-xl ${styles[type]} flex gap-3`}>
      <div className="flex-shrink-0 mt-0.5">{icons[type]}</div>
      <div>
        <h5 className="font-semibold mb-1 text-sm">{title || defaultTitles[type]}</h5>
        <div className="text-sm opacity-90 leading-relaxed">{children}</div>
      </div>
    </div>
  );
};

const PackageManagerTabs: React.FC<{ npm: string; pnpm: string; yarn: string; global?: boolean }> = ({ npm, pnpm, yarn, global = false }) => {
  const [active, setActive] = useState<'npm' | 'pnpm' | 'yarn'>('npm');

  const codes = { npm, pnpm, yarn };

  return (
    <div className="my-6 rounded-xl overflow-hidden border border-gray-200 bg-white shadow-sm">
      <div className="flex border-b border-gray-200 bg-gray-50">
        {(['npm', 'pnpm', 'yarn'] as const).map((pm) => (
          <button
            key={pm}
            onClick={() => setActive(pm)}
            className={`px-4 py-2.5 text-sm font-medium transition-colors border-b-2 ${
              active === pm
                ? 'border-[#087ea4] text-[#087ea4] bg-white'
                : 'border-transparent text-gray-500 hover:text-gray-900 hover:bg-gray-100'
            }`}
          >
            {pm}
          </button>
        ))}
        {global && (
          <div className="ml-auto px-4 py-2.5 text-xs text-gray-400 flex items-center">
            Global Install
          </div>
        )}
      </div>
      <div className="bg-white px-4">
        <CodeSnippet code={codes[active]} />
      </div>
    </div>
  );
};

// --- Main Page Component ---

export default function TenantCliDocsPage() {
  const [activeSection, setActiveSection] = useState('overview');

  const sections = [
    { id: 'overview', title: 'Overview' },
    { id: 'installation', title: 'Installation' },
    { id: 'config-file', title: 'Configuration File' },
    { 
      id: 'commands', 
      title: 'Commands',
      subsections: [
        { id: 'cmd-list', title: 'tenant list' },
        { id: 'cmd-create', title: 'tenant create' },
        { id: 'cmd-update', title: 'tenant update' },
        { id: 'cmd-delete', title: 'tenant delete' },
        { id: 'cmd-migrate', title: 'tenant migrate' },
        { id: 'cmd-migrate-all', title: 'tenant migrate-all' },
        { id: 'cmd-seed', title: 'tenant seed' },
        { id: 'cmd-relationships', title: 'tenant relationships' },
        { id: 'cmd-share', title: 'tenant share' }
      ]
    },
    { id: 'terminal-output', title: 'Terminal Output' },
    { id: 'examples', title: 'Workflow Examples' },
    { id: 'ci-cd', title: 'CI/CD Integration' },
  ];

  // Intersection Observer for TOC active state
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        // Find the first intersecting section
        const visibleSection = entries.find((entry) => entry.isIntersecting);
        if (visibleSection) {
          setActiveSection(visibleSection.target.id);
        }
      },
      { rootMargin: '-100px 0px -80% 0px' }
    );

    const sectionElements = document.querySelectorAll('section[id], div[id^="cmd-"]');
    sectionElements.forEach((el) => observer.observe(el));

    return () => sectionElements.forEach((el) => observer.unobserve(el));
  }, []);

  const [activeConfigTab, setActiveConfigTab] = useState<'prisma' | 'mongodb' | 'typeorm'>('prisma');

  const configExamples = {
    prisma: `// tenant.config.ts\nimport { TenantManager } from '@node-tenant/tenant-core';\nimport { createPrismaStorage } from '@node-tenant/tenant-storage-prisma';\nimport { PrismaClient } from '@prisma/client';\n\nconst prisma = new PrismaClient();\n\nexport const manager = new TenantManager({ \n  storage: createPrismaStorage(prisma) \n});`,
    mongodb: `// tenant.config.ts\nimport { TenantManager } from '@node-tenant/tenant-core';\nimport { createMongoStorage } from '@node-tenant/tenant-storage-mongo';\nimport { MongoClient } from 'mongodb';\n\nconst client = new MongoClient(process.env.MONGODB_URI!);\n\nexport const manager = new TenantManager({ \n  storage: createMongoStorage(client.db('multitenant')) \n});`,
    typeorm: `// tenant.config.ts\nimport { TenantManager } from '@node-tenant/tenant-core';\nimport { createTypeORMStorage } from '@node-tenant/tenant-storage-typeorm';\nimport { dataSource } from './data-source';\n\nexport const manager = new TenantManager({ \n  storage: createTypeORMStorage(dataSource) \n});`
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
              <BookOpen className="w-4 h-4" /> Docs
            </Link>
            <a href="https://github.com" target="_blank" rel="noreferrer" className="hidden sm:flex items-center gap-1.5 text-sm font-semibold text-gray-600 hover:text-gray-900 transition-colors">
              GitHub <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-7xl flex-1 px-6">
        {/* Left TOC sidebar */}
        <aside className="hidden md:block w-64 shrink-0 border-r border-gray-200 pr-6 py-8 sticky top-16 h-[calc(100vh-4rem)] overflow-y-auto">
          <p className="text-xs font-semibold uppercase tracking-widest text-gray-400 mb-4">On this page</p>
          <nav className="space-y-1">
            {sections.map((section) => (
              <div key={section.id}>
                <a
                  href={`#${section.id}`}
                  className={`block py-1.5 px-3 rounded-md transition-colors text-sm ${
                    activeSection === section.id
                      ? 'bg-[#087ea4]/10 text-[#087ea4] font-medium'
                      : 'text-gray-600 hover:text-[#087ea4] hover:bg-gray-100'
                  }`}
                >
                  {section.title}
                </a>
                
                {/* Subsections for Commands */}
                {section.subsections && (
                  <div className="ml-4 pl-3 mt-1 space-y-1 border-l border-gray-200">
                    {section.subsections.map((sub) => (
                      <a
                        key={sub.id}
                        href={`#${sub.id}`}
                        className={`block py-1 px-2 rounded-md transition-colors text-xs font-mono ${
                          activeSection === sub.id
                            ? 'text-[#087ea4] font-semibold bg-[#087ea4]/5'
                            : 'text-gray-500 hover:text-[#087ea4] hover:bg-gray-100'
                        }`}
                      >
                        {sub.title}
                      </a>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </nav>
          <div className="mt-8 pt-6 border-t border-gray-200">
            <Link href="/docs" className="flex items-center gap-1 text-sm font-semibold text-gray-600 hover:text-[#087ea4] transition-colors">
              <ArrowLeft className="w-4 h-4" /> Back to Docs
            </Link>
          </div>
        </aside>

        <main className="flex-1 min-w-0 py-8 md:pl-10">
          {/* Breadcrumb */}
          <nav className="flex items-center text-sm text-gray-500 mb-8 font-medium">
            <Link href="/docs" className="hover:text-gray-900 transition-colors flex items-center gap-1">
              <BookOpen size={16} /> Docs
            </Link>
            <ChevronRight size={16} className="mx-1" />
            <span className="text-gray-900 flex items-center gap-1">
              <Terminal size={16} /> CLI
            </span>
          </nav>

          {/* Hero / Overview */}
          <section id="overview" className="mb-16 scroll-mt-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#087ea4]/10 text-[#087ea4] text-sm font-semibold mb-6 border border-[#087ea4]/20">
              <Package size={16} />
              @node-tenant/tenant-cli
            </div>
            
            <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-gray-900 mb-6">
              Command Line Interface
            </h1>
            
            <p className="text-lg text-gray-600 leading-relaxed mb-6 max-w-3xl">
              <strong>What is this?</strong> The CLI (Command Line Interface) is a powerful terminal tool that acts as the "control panel" for your multi-tenant application. Instead of writing custom scripts to add new customers or update databases, you can just run simple commands in your terminal!
            </p>

            <div className="bg-blue-50 border-l-4 border-blue-500 p-4 mb-10">
              <h4 className="font-bold text-blue-800 mb-1">Real-world Analogy</h4>
              <p className="text-sm text-blue-900">
                If <code>tenant-core</code> is the engine of your car, the CLI is the steering wheel and dashboard. It lets you safely drive the car, check the fuel (list tenants), and perform maintenance (run migrations) without ever having to open the hood and touch the engine directly!
              </p>
            </div>

            <div className="grid sm:grid-cols-3 gap-6">
              <div className="p-6 rounded-2xl bg-white border border-gray-200 shadow-sm hover:shadow-md transition-shadow">
                <Zap className="w-8 h-8 text-[#087ea4] mb-4" />
                <h3 className="text-lg font-semibold mb-2">Zero Config</h3>
                <p className="text-sm text-gray-600">It automatically finds your <code>tenant.config.ts</code> file and instantly knows which database you are using!</p>
              </div>
              <div className="p-6 rounded-2xl bg-white border border-gray-200 shadow-sm hover:shadow-md transition-shadow">
                <Code className="w-8 h-8 text-[#087ea4] mb-4" />
                <h3 className="text-lg font-semibold mb-2">Interactive</h3>
                <p className="text-sm text-gray-600">Enjoy beautiful colored terminal output, animated spinners, formatted tables, and safe confirmation prompts.</p>
              </div>
              <div className="p-6 rounded-2xl bg-white border border-gray-200 shadow-sm hover:shadow-md transition-shadow">
                <Shield className="w-8 h-8 text-[#087ea4] mb-4" />
                <h3 className="text-lg font-semibold mb-2">Full Lifecycle</h3>
                <p className="text-sm text-gray-600">Create customers, update their details, run their database migrations, and even safely delete them.</p>
              </div>
            </div>
          </section>

          <hr className="border-gray-200 my-12" />

          {/* Installation */}
          <section id="installation" className="mb-16 scroll-mt-4">
            <h2 className="text-3xl font-bold mb-6 flex items-center gap-3">
              <Play className="text-[#087ea4]" />
              Installation
            </h2>
            <p className="text-gray-600 mb-4">
              <strong>How do I install it?</strong> You have two choices. You can either install it globally on your computer (so you can use it in any project), or you can use `npx` to download and run it just one time.
            </p>

            <Alert type="tip">
              <strong>Our Recommendation:</strong> Using <code>npx @node-tenant/tenant-cli</code> is usually better because you are guaranteed to always use the absolute latest version!
            </Alert>

            <h3 className="text-xl font-semibold mt-8 mb-4">Global Installation (Install once on your PC)</h3>
            <PackageManagerTabs 
              global
              npm="npm install -g @node-tenant/tenant-cli"
              pnpm="pnpm add -g @node-tenant/tenant-cli"
              yarn="yarn global add @node-tenant/tenant-cli"
            />

            <h3 className="text-xl font-semibold mt-8 mb-4">One-time Use (NPX)</h3>
            <CodeSnippet code="npx @node-tenant/tenant-cli list" />
          </section>

          {/* Config File */}
          <section id="config-file" className="mb-16 scroll-mt-4">
            <h2 className="text-3xl font-bold mb-6 flex items-center gap-3">
              <Settings className="text-[#087ea4]" />
              Configuration File
            </h2>
            <p className="text-gray-600 mb-6">
              <strong>How does the CLI know about my database?</strong> 
              For the CLI to work, you must create a configuration file at the root of your project folder. The CLI will automatically look for a file named <code>tenant.config.ts</code>, <code>tenant.config.js</code>, or <code>tenant.config.mjs</code>. 
              <br/><br/>
              <strong>CRITICAL:</strong> Inside this file, you MUST export your <code>TenantManager</code> variable as exactly <code>manager</code>. This is the only way the CLI can plug into your database!
            </p>

            <div className="rounded-xl overflow-hidden border border-gray-200 bg-white shadow-sm">
              <div className="flex border-b border-gray-200 bg-gray-50">
                {(['prisma', 'mongodb', 'typeorm'] as const).map((tab) => (
                  <button
                    key={tab}
                    onClick={() => setActiveConfigTab(tab)}
                    className={`px-5 py-3 text-sm font-medium transition-colors border-b-2 capitalize ${
                      activeConfigTab === tab
                        ? 'border-[#087ea4] text-[#087ea4] bg-white'
                        : 'border-transparent text-gray-500 hover:text-gray-900 hover:bg-gray-100'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
              <div className="bg-white px-4">
                <CodeSnippet code={configExamples[activeConfigTab]} />
              </div>
            </div>
          </section>

          {/* Commands */}
          <section id="commands" className="mb-16 scroll-mt-4">
            <h2 className="text-3xl font-bold mb-6 flex items-center gap-3">
              <Terminal className="text-[#087ea4]" />
              CLI Commands
            </h2>
            <p className="text-gray-600 mb-10 leading-relaxed">
              <strong>What can I do with the CLI?</strong> Below is a complete list of commands you can type into your terminal. Each command is designed to perform a specific task, like creating a new customer or deleting an old one. 
              <br/><br/>
              <strong>Tip:</strong> If you ever forget these commands, you can always type <code>tenant --help</code> in your terminal to see a cheat sheet!
            </p>

            <div className="space-y-12">
              
              {/* List */}
              <div id="cmd-list" className="scroll-mt-2 bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-sm">
                <div className="bg-gray-50 px-6 py-4 border-b border-gray-200 flex items-center gap-3">
                  <Terminal size={18} className="text-gray-500" />
                  <code className="text-gray-900 font-bold font-mono text-lg">tenant list</code>
                </div>
                <div className="p-6">
                  <p className="text-gray-600 mb-6 flex items-center gap-2">
                    <List size={18} className="text-gray-400" /> Lists all tenants in a beautifully formatted terminal table.
                  </p>
                  
                  <h4 className="text-sm font-bold text-gray-900 uppercase tracking-wider mb-4">Options</h4>
                  <div className="overflow-x-auto rounded-lg border border-gray-200 mb-6">
                    <table className="w-full text-sm text-left text-gray-600">
                      <thead className="text-xs text-gray-700 uppercase bg-gray-50">
                        <tr>
                          <th className="px-4 py-3 font-semibold">Flag</th>
                          <th className="px-4 py-3 font-semibold">Type</th>
                          <th className="px-4 py-3 font-semibold">Description</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr className="border-b border-gray-200">
                          <td className="px-4 py-3 font-mono text-[#087ea4]">--status &lt;status&gt;</td>
                          <td className="px-4 py-3 font-mono text-xs">string</td>
                          <td className="px-4 py-3">Filter tenants by status (active, suspended, inactive).</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                  
                  <h4 className="text-sm font-bold text-gray-900 uppercase tracking-wider mb-2">Example</h4>
                  <CodeSnippet code="tenant list --status active" />
                </div>
              </div>

              {/* Create */}
              <div id="cmd-create" className="scroll-mt-2 bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-sm">
                <div className="bg-gray-50 px-6 py-4 border-b border-gray-200 flex items-center gap-3">
                  <Terminal size={18} className="text-gray-500" />
                  <code className="text-gray-900 font-bold font-mono text-lg">tenant create</code>
                </div>
                <div className="p-6">
                  <p className="text-gray-600 mb-6 flex items-center gap-2">
                    <Plus size={18} className="text-gray-400" /> Creates and provisions a new tenant in the system.
                  </p>
                  
                  <h4 className="text-sm font-bold text-gray-900 uppercase tracking-wider mb-4">Options</h4>
                  <div className="overflow-x-auto rounded-lg border border-gray-200 mb-6">
                    <table className="w-full text-sm text-left text-gray-600">
                      <thead className="text-xs text-gray-700 uppercase bg-gray-50">
                        <tr>
                          <th className="px-4 py-3 font-semibold">Flag</th>
                          <th className="px-4 py-3 font-semibold">Type</th>
                          <th className="px-4 py-3 font-semibold">Required</th>
                          <th className="px-4 py-3 font-semibold">Description</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr className="border-b border-gray-200">
                          <td className="px-4 py-3 font-mono text-[#087ea4]">--name &lt;name&gt;</td>
                          <td className="px-4 py-3 font-mono text-xs">string</td>
                          <td className="px-4 py-3"><span className="bg-red-50 text-red-700 border border-red-200 text-xs font-medium px-2 py-0.5 rounded">Yes</span></td>
                          <td className="px-4 py-3">The display name of the tenant.</td>
                        </tr>
                        <tr className="border-b border-gray-200">
                          <td className="px-4 py-3 font-mono text-[#087ea4]">--slug &lt;slug&gt;</td>
                          <td className="px-4 py-3 font-mono text-xs">string</td>
                          <td className="px-4 py-3"><span className="bg-red-50 text-red-700 border border-red-200 text-xs font-medium px-2 py-0.5 rounded">Yes</span></td>
                          <td className="px-4 py-3">Unique URL-friendly identifier.</td>
                        </tr>
                        <tr className="border-b border-gray-200">
                          <td className="px-4 py-3 font-mono text-[#087ea4]">--strategy &lt;strategy&gt;</td>
                          <td className="px-4 py-3 font-mono text-xs">enum</td>
                          <td className="px-4 py-3">No</td>
                          <td className="px-4 py-3">Isolation strategy (`tenantId`, `schema`, `database`). Default: `tenantId`.</td>
                        </tr>
                        <tr className="border-b border-gray-200">
                          <td className="px-4 py-3 font-mono text-[#087ea4]">--org &lt;orgId&gt;</td>
                          <td className="px-4 py-3 font-mono text-xs">string</td>
                          <td className="px-4 py-3">No</td>
                          <td className="px-4 py-3">Associate tenant with an Organization ID.</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                  <CodeSnippet code="tenant create --name 'Acme Corp' --slug 'acme' --strategy schema" />
                </div>
              </div>

              {/* Update */}
              <div id="cmd-update" className="scroll-mt-2 bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-sm">
                <div className="bg-gray-50 px-6 py-4 border-b border-gray-200 flex items-center gap-3">
                  <Terminal size={18} className="text-gray-500" />
                  <code className="text-gray-900 font-bold font-mono text-lg">tenant update &lt;id&gt;</code>
                </div>
                <div className="p-6">
                  <p className="text-gray-600 mb-6 flex items-center gap-2">
                    <Edit size={18} className="text-gray-400" /> Modifies an existing tenant's properties or status.
                  </p>
                  <div className="overflow-x-auto rounded-lg border border-gray-200 mb-6">
                    <table className="w-full text-sm text-left text-gray-600">
                      <thead className="text-xs text-gray-700 uppercase bg-gray-50">
                        <tr>
                          <th className="px-4 py-3 font-semibold">Flag</th>
                          <th className="px-4 py-3 font-semibold">Type</th>
                          <th className="px-4 py-3 font-semibold">Description</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr className="border-b border-gray-200">
                          <td className="px-4 py-3 font-mono text-[#087ea4]">--name &lt;name&gt;</td>
                          <td className="px-4 py-3 font-mono text-xs">string</td>
                          <td className="px-4 py-3">New display name for the tenant.</td>
                        </tr>
                        <tr className="border-b border-gray-200">
                          <td className="px-4 py-3 font-mono text-[#087ea4]">--status &lt;status&gt;</td>
                          <td className="px-4 py-3 font-mono text-xs">string</td>
                          <td className="px-4 py-3">Update lifecycle status (`active`, `suspended`).</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                  <CodeSnippet code="tenant update 5f8d0a2b9d3e2a1b3c4d5e6f --status suspended" />
                </div>
              </div>

              {/* Delete */}
              <div id="cmd-delete" className="scroll-mt-2 bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-sm">
                <div className="bg-gray-50 px-6 py-4 border-b border-gray-200 flex items-center gap-3">
                  <Terminal size={18} className="text-gray-500" />
                  <code className="text-gray-900 font-bold font-mono text-lg">tenant delete &lt;id&gt;</code>
                </div>
                <div className="p-6">
                  <p className="text-gray-600 mb-6 flex items-center gap-2">
                    <Trash2 size={18} className="text-gray-400" /> Permanently deletes a tenant and all associated data.
                  </p>
                  <Alert type="warning">This action is destructive and irreversible. By default, an interactive prompt will ask for confirmation.</Alert>
                  <div className="overflow-x-auto rounded-lg border border-gray-200 mb-6">
                    <table className="w-full text-sm text-left text-gray-600">
                      <thead className="text-xs text-gray-700 uppercase bg-gray-50">
                        <tr>
                          <th className="px-4 py-3 font-semibold">Flag</th>
                          <th className="px-4 py-3 font-semibold">Type</th>
                          <th className="px-4 py-3 font-semibold">Description</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr className="border-b border-gray-200">
                          <td className="px-4 py-3 font-mono text-[#087ea4]">--confirm</td>
                          <td className="px-4 py-3 font-mono text-xs">boolean</td>
                          <td className="px-4 py-3">Skips the interactive confirmation prompt (useful for CI/CD).</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                  <CodeSnippet code="tenant delete 5f8d0a2b9d3e2a1b3c4d5e6f --confirm" />
                </div>
              </div>

              {/* Migrate */}
              <div id="cmd-migrate" className="scroll-mt-2 bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-sm">
                <div className="bg-gray-50 px-6 py-4 border-b border-gray-200 flex items-center gap-3">
                  <Terminal size={18} className="text-gray-500" />
                  <code className="text-gray-900 font-bold font-mono text-lg">tenant migrate &lt;id&gt;</code>
                </div>
                <div className="p-6">
                  <p className="text-gray-600 mb-6 flex items-center gap-2">
                    <Database size={18} className="text-gray-400" /> Executes pending database migrations for a specific tenant.
                  </p>
                  <div className="overflow-x-auto rounded-lg border border-gray-200 mb-6">
                    <table className="w-full text-sm text-left text-gray-600">
                      <thead className="text-xs text-gray-700 uppercase bg-gray-50">
                        <tr>
                          <th className="px-4 py-3 font-semibold">Flag</th>
                          <th className="px-4 py-3 font-semibold">Type</th>
                          <th className="px-4 py-3 font-semibold">Description</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr className="border-b border-gray-200">
                          <td className="px-4 py-3 font-mono text-[#087ea4]">--path &lt;path&gt;</td>
                          <td className="px-4 py-3 font-mono text-xs">string</td>
                          <td className="px-4 py-3">Custom directory path to migration files.</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                  <CodeSnippet code="tenant migrate my-tenant-id --path ./src/db/migrations" />
                </div>
              </div>

              {/* Migrate All */}
              <div id="cmd-migrate-all" className="scroll-mt-2 bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-sm">
                <div className="bg-gray-50 px-6 py-4 border-b border-gray-200 flex items-center gap-3">
                  <Terminal size={18} className="text-gray-500" />
                  <code className="text-gray-900 font-bold font-mono text-lg">tenant migrate-all</code>
                </div>
                <div className="p-6">
                  <p className="text-gray-600 mb-6 flex items-center gap-2">
                    <RefreshCw size={18} className="text-gray-400" /> Executes pending migrations sequentially across ALL active tenants.
                  </p>
                  <div className="overflow-x-auto rounded-lg border border-gray-200 mb-6">
                    <table className="w-full text-sm text-left text-gray-600">
                      <thead className="text-xs text-gray-700 uppercase bg-gray-50">
                        <tr>
                          <th className="px-4 py-3 font-semibold">Flag</th>
                          <th className="px-4 py-3 font-semibold">Type</th>
                          <th className="px-4 py-3 font-semibold">Description</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr className="border-b border-gray-200">
                          <td className="px-4 py-3 font-mono text-[#087ea4]">--path &lt;path&gt;</td>
                          <td className="px-4 py-3 font-mono text-xs">string</td>
                          <td className="px-4 py-3">Custom directory path to migration files.</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                  <CodeSnippet code="tenant migrate-all" />
                </div>
              </div>

               {/* Seed */}
               <div id="cmd-seed" className="scroll-mt-2 bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-sm">
                <div className="bg-gray-50 px-6 py-4 border-b border-gray-200 flex items-center gap-3">
                  <Terminal size={18} className="text-gray-500" />
                  <code className="text-gray-900 font-bold font-mono text-lg">tenant seed &lt;id&gt;</code>
                </div>
                <div className="p-6">
                  <p className="text-gray-600 mb-6 flex items-center gap-2">
                    <Code size={18} className="text-gray-400" /> Seeds a tenant's database with initial or dummy data.
                  </p>
                  <CodeSnippet code="tenant seed my-tenant-id" />
                </div>
              </div>

              {/* Relationships */}
              <div id="cmd-relationships" className="scroll-mt-2 bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-sm">
                <div className="bg-gray-50 px-6 py-4 border-b border-gray-200 flex items-center gap-3">
                  <Terminal size={18} className="text-gray-500" />
                  <code className="text-gray-900 font-bold font-mono text-lg">tenant relationships &lt;tenantId&gt;</code>
                </div>
                <div className="p-6">
                  <p className="text-gray-600 mb-6 flex items-center gap-2">
                    <GitBranch size={18} className="text-gray-400" /> Lists all cross-tenant relationships for a given tenant in a formatted table.
                  </p>
                  <CodeSnippet code="tenant relationships my-tenant-id" />
                </div>
              </div>

              {/* Share */}
              <div id="cmd-share" className="scroll-mt-2 bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-sm">
                <div className="bg-gray-50 px-6 py-4 border-b border-gray-200 flex items-center gap-3">
                  <Terminal size={18} className="text-gray-500" />
                  <code className="text-gray-900 font-bold font-mono text-lg">tenant share</code>
                </div>
                <div className="p-6">
                  <p className="text-gray-600 mb-6 flex items-center gap-2">
                    <Share2 size={18} className="text-gray-400" /> Shares a specific resource from an owner tenant to a target tenant.
                  </p>
                  
                  <h4 className="text-sm font-bold text-gray-900 uppercase tracking-wider mb-4">Options</h4>
                  <div className="overflow-x-auto rounded-lg border border-gray-200 mb-6">
                    <table className="w-full text-sm text-left text-gray-600">
                      <thead className="text-xs text-gray-700 uppercase bg-gray-50">
                        <tr>
                          <th className="px-4 py-3 font-semibold">Flag</th>
                          <th className="px-4 py-3 font-semibold">Type</th>
                          <th className="px-4 py-3 font-semibold">Required</th>
                          <th className="px-4 py-3 font-semibold">Description</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr className="border-b border-gray-200">
                          <td className="px-4 py-3 font-mono text-[#087ea4]">--resource-type &lt;type&gt;</td>
                          <td className="px-4 py-3 font-mono text-xs">string</td>
                          <td className="px-4 py-3"><span className="bg-red-50 text-red-700 border border-red-200 text-xs font-medium px-2 py-0.5 rounded">Yes</span></td>
                          <td className="px-4 py-3">Type of resource (e.g. `candidate`, `report`).</td>
                        </tr>
                        <tr className="border-b border-gray-200">
                          <td className="px-4 py-3 font-mono text-[#087ea4]">--resource-id &lt;id&gt;</td>
                          <td className="px-4 py-3 font-mono text-xs">string</td>
                          <td className="px-4 py-3"><span className="bg-red-50 text-red-700 border border-red-200 text-xs font-medium px-2 py-0.5 rounded">Yes</span></td>
                          <td className="px-4 py-3">ID of the resource to share.</td>
                        </tr>
                        <tr className="border-b border-gray-200">
                          <td className="px-4 py-3 font-mono text-[#087ea4]">--owner &lt;tenantId&gt;</td>
                          <td className="px-4 py-3 font-mono text-xs">string</td>
                          <td className="px-4 py-3"><span className="bg-red-50 text-red-700 border border-red-200 text-xs font-medium px-2 py-0.5 rounded">Yes</span></td>
                          <td className="px-4 py-3">Tenant ID that owns the resource.</td>
                        </tr>
                        <tr className="border-b border-gray-200">
                          <td className="px-4 py-3 font-mono text-[#087ea4]">--target &lt;tenantId&gt;</td>
                          <td className="px-4 py-3 font-mono text-xs">string</td>
                          <td className="px-4 py-3"><span className="bg-red-50 text-red-700 border border-red-200 text-xs font-medium px-2 py-0.5 rounded">Yes</span></td>
                          <td className="px-4 py-3">Tenant ID receiving access.</td>
                        </tr>
                        <tr className="border-b border-gray-200">
                          <td className="px-4 py-3 font-mono text-[#087ea4]">--permission &lt;perm&gt;</td>
                          <td className="px-4 py-3 font-mono text-xs">enum</td>
                          <td className="px-4 py-3">No</td>
                          <td className="px-4 py-3">Access level: `read`, `write`, `admin`, `owner`. Default: `read`.</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                  <CodeSnippet code="tenant share --resource-type candidate --resource-id c123 --owner org-A --target org-B --permission read" />
                </div>
              </div>

            </div>
          </section>

          <hr className="border-gray-200 my-12" />

          {/* Terminal Output Showcase */}
          <section id="terminal-output" className="mb-16 scroll-mt-4">
            <h2 className="text-3xl font-bold mb-6 flex items-center gap-3">
              <Terminal className="text-[#087ea4]" />
              Terminal Output
            </h2>
            <p className="text-gray-600 mb-6">
              The CLI uses `chalk` and `table` for rich formatting, and `ora` for elegant loading animations. 
              Here's an example of what <code>tenant list</code> looks like in your terminal.
            </p>

            <div className="bg-[#0c0c0c] rounded-xl p-5 border border-gray-200 font-mono text-sm overflow-x-auto shadow-sm relative">
              <div className="flex gap-2 mb-4">
                <div className="w-3 h-3 rounded-full bg-red-500"></div>
                <div className="w-3 h-3 rounded-full bg-yellow-500"></div>
                <div className="w-3 h-3 rounded-full bg-green-500"></div>
              </div>
              <div className="text-gray-300">
                <span className="text-green-400">➜</span> <span className="text-blue-400">~</span> <span className="text-white">tenant list</span>
              </div>
              <div className="mt-4 text-gray-300">
                Fetching tenants...<br/><br/>
                <table className="min-w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-gray-700">
                      <th className="py-2 pr-6 text-gray-400 font-normal">ID</th>
                      <th className="py-2 pr-6 text-gray-400 font-normal">Slug</th>
                      <th className="py-2 pr-6 text-gray-400 font-normal">Name</th>
                      <th className="py-2 pr-6 text-gray-400 font-normal">Strategy</th>
                      <th className="py-2 pr-6 text-gray-400 font-normal">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="py-2 pr-6 text-gray-300">60a1b2c3...</td>
                      <td className="py-2 pr-6 text-blue-300">acme-corp</td>
                      <td className="py-2 pr-6 text-gray-300">Acme Corporation</td>
                      <td className="py-2 pr-6 text-purple-300">schema</td>
                      <td className="py-2 pr-6"><span className="text-green-500">● Active</span></td>
                    </tr>
                    <tr>
                      <td className="py-2 pr-6 text-gray-300">70b2c3d4...</td>
                      <td className="py-2 pr-6 text-blue-300">startup-inc</td>
                      <td className="py-2 pr-6 text-gray-300">Startup Inc</td>
                      <td className="py-2 pr-6 text-purple-300">tenantId</td>
                      <td className="py-2 pr-6"><span className="text-yellow-500">● Suspended</span></td>
                    </tr>
                    <tr>
                      <td className="py-2 pr-6 text-gray-300">80c3d4e5...</td>
                      <td className="py-2 pr-6 text-blue-300">legacy-app</td>
                      <td className="py-2 pr-6 text-gray-300">Legacy App</td>
                      <td className="py-2 pr-6 text-purple-300">database</td>
                      <td className="py-2 pr-6"><span className="text-red-500">● Inactive</span></td>
                    </tr>
                  </tbody>
                </table>
                <div className="mt-4 text-gray-500">Total: 3 tenants found.</div>
              </div>
            </div>
            
            <Alert type="note">
              When creating or deleting a tenant, the CLI displays an animated spinner to indicate background processing, ensuring the terminal doesn't freeze during long database operations.
            </Alert>
          </section>

          {/* Examples */}
          <section id="examples" className="mb-16 scroll-mt-4">
            <h2 className="text-3xl font-bold mb-8 flex items-center gap-3">
              <BookOpen className="text-[#087ea4]" />
              Workflow Examples
            </h2>

            <div className="space-y-8">
              <div className="bg-gray-50 p-6 rounded-2xl border border-gray-200">
                <h3 className="text-xl font-semibold mb-3 flex items-center gap-2">
                  <span className="flex items-center justify-center w-6 h-6 rounded-full bg-[#087ea4] text-white text-xs font-bold">1</span>
                  Onboarding a New Customer
                </h3>
                <p className="text-gray-600 mb-4">Complete end-to-end setup of a new tenant, executing schemas, and seeding initial data.</p>
                <CodeSnippet code={`# 1. Create the tenant record\ntenant create --name "Global Tech" --slug "global-tech" --strategy schema\n\n# 2. Run migrations to build their specific schema\ntenant migrate global-tech\n\n# 3. Seed default roles, configs, and dummy data\ntenant seed global-tech`} />
              </div>

              <div className="bg-gray-50 p-6 rounded-2xl border border-gray-200">
                <h3 className="text-xl font-semibold mb-3 flex items-center gap-2">
                  <span className="flex items-center justify-center w-6 h-6 rounded-full bg-[#087ea4] text-white text-xs font-bold">2</span>
                  Suspending a Tenant
                </h3>
                <p className="text-gray-600 mb-4">Temporarily pause a tenant's access (e.g. unpaid invoice).</p>
                <CodeSnippet code={`# Update status to suspended\ntenant update 60a1b2c3 --status suspended`} />
              </div>

              <div className="bg-gray-50 p-6 rounded-2xl border border-gray-200">
                <h3 className="text-xl font-semibold mb-3 flex items-center gap-2">
                  <span className="flex items-center justify-center w-6 h-6 rounded-full bg-[#087ea4] text-white text-xs font-bold">3</span>
                  Sharing Resources
                </h3>
                <p className="text-gray-600 mb-4">Allow a parent organization to read reports from a sub-tenant.</p>
                <CodeSnippet code={`tenant share \\\n  --resource-type "quarterly_report" \\\n  --resource-id "qr-2026-Q3" \\\n  --owner "sub-tenant-id" \\\n  --target "parent-org-id" \\\n  --permission "read"`} />
              </div>
            </div>
          </section>

          {/* CI/CD Integration */}
          <section id="ci-cd" className="mb-16 scroll-mt-4">
            <h2 className="text-3xl font-bold mb-6 flex items-center gap-3">
              <Users className="text-[#087ea4]" />
              CI/CD Integration
            </h2>
            <p className="text-gray-600 mb-6">
              The CLI is designed to run seamlessly inside continuous integration pipelines. 
              All interactive prompts can be bypassed using specific flags, and proper exit codes (0 for success, 1+ for errors) are emitted.
            </p>

            <Alert type="tip" title="Non-interactive mode">
              Always use the <code>--confirm</code> flag for destructive actions like <code>delete</code> to prevent the pipeline from hanging on an inquirer prompt.
            </Alert>

            <h3 className="text-xl font-semibold mt-8 mb-4">GitHub Actions Example</h3>
            <p className="text-gray-600 mb-4">Automatically run migrations across all tenants after deploying a new release:</p>
            
            <CodeSnippet code={`name: Deploy and Migrate\n\non:\n  push:\n    branches: [ "main" ]\n\njobs:\n  deploy:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v3\n      \n      - name: Setup Node.js\n        uses: actions/setup-node@v3\n        with:\n          node-version: '18'\n          \n      - name: Install dependencies\n        run: npm ci\n        \n      - name: Run Global Tenant Migrations\n        env:\n          DATABASE_URL: \${{ secrets.DATABASE_URL }}\n        run: npx @node-tenant/tenant-cli migrate-all --path ./src/db/migrations`} />
          </section>

        </main>
      </div>

      <footer className="border-t border-gray-200 bg-gray-50 py-8">
        <div className="mx-auto max-w-7xl px-6 text-center text-sm text-gray-500">
          <p>© 2026 @node-tenant. Built under MIT License.</p>
        </div>
      </footer>
    </div>
  );
}
