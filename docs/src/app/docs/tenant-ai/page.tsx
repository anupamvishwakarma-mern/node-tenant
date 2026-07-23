"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Brain, Zap, Shield, Terminal, Code, BookOpen, Copy, Check,
  ChevronRight, ArrowLeft, Package, Cpu, Database, ArrowRight,
  Lightbulb, AlertCircle, Info, Home, ExternalLink
} from 'lucide-react';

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
      const keywords = ['import', 'from', 'const', 'let', 'await', 'async', 'function', 'export', 'class', 'new', 'return', 'type', 'interface', 'extends', 'true', 'false', 'default', 'switch', 'case', 'if', 'else', 'try', 'catch', 'throw'];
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
      <pre><code>{highlightCode(code)}</code></pre>
    </div>
  );
};

const Alert = ({ type, title, children }: { type: 'note' | 'tip' | 'warning'; title?: string; children: React.ReactNode }) => {
  const styles = {
    note: "bg-blue-50 border-l-4 border-[#087ea4] text-blue-800",
    tip: "bg-green-50 border-l-4 border-[#417e38] text-green-800",
    warning: "bg-amber-50 border-l-4 border-amber-500 text-amber-800"
  };

  const icons = {
    note: <Info className="w-5 h-5 text-[#087ea4]" />,
    tip: <Lightbulb className="w-5 h-5 text-[#417e38]" />,
    warning: <AlertCircle className="w-5 h-5 text-amber-500" />
  };

  return (
    <div className={`flex gap-3 p-4 my-6 ${styles[type]}`}>
      <div className="shrink-0 mt-0.5">{icons[type]}</div>
      <div>
        {title && <h5 className="font-semibold mb-1">{title}</h5>}
        <div className="text-sm opacity-90">{children}</div>
      </div>
    </div>
  );
};

export default function TenantAIDocsPage() {
  const [pkgManager, setPkgManager] = useState<'npm' | 'pnpm' | 'yarn'>('npm');

  const scrollTo = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <div className="min-h-screen flex flex-col font-sans bg-white text-gray-900">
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
        {/* Left TOC sidebar - sticky */}
        <aside className="hidden md:block w-64 shrink-0 border-r border-gray-200 pr-6 py-8 sticky top-16 h-[calc(100vh-4rem)] overflow-y-auto">
          <p className="text-xs font-semibold uppercase tracking-widest text-gray-400 mb-4">On this page</p>
          <nav className="space-y-1">
            <button onClick={() => scrollTo('overview')} className="w-full flex items-center justify-between text-left text-sm text-gray-600 hover:text-[#087ea4] transition-colors py-1">Overview <ChevronRight className="w-3 h-3 opacity-50" /></button>
            <button onClick={() => scrollTo('how-it-works')} className="w-full flex items-center justify-between text-left text-sm text-gray-600 hover:text-[#087ea4] transition-colors py-1">How it works <ChevronRight className="w-3 h-3 opacity-50" /></button>
            <button onClick={() => scrollTo('installation')} className="w-full flex items-center justify-between text-left text-sm text-gray-600 hover:text-[#087ea4] transition-colors py-1">Installation <ChevronRight className="w-3 h-3 opacity-50" /></button>
            <button onClick={() => scrollTo('configuration')} className="w-full flex items-center justify-between text-left text-sm text-gray-600 hover:text-[#087ea4] transition-colors py-1">Configuration <ChevronRight className="w-3 h-3 opacity-50" /></button>
            <button onClick={() => scrollTo('api-reference')} className="w-full flex items-center justify-between text-left text-sm text-gray-600 hover:text-[#087ea4] transition-colors py-1">API Reference <ChevronRight className="w-3 h-3 opacity-50" /></button>
            <button onClick={() => scrollTo('tools')} className="w-full flex items-center justify-between text-left text-sm text-gray-600 hover:text-[#087ea4] transition-colors py-1">Tools <ChevronRight className="w-3 h-3 opacity-50" /></button>
            <button onClick={() => scrollTo('rag')} className="w-full flex items-center justify-between text-left text-sm text-gray-600 hover:text-[#087ea4] transition-colors py-1">RAG <ChevronRight className="w-3 h-3 opacity-50" /></button>
            <button onClick={() => scrollTo('examples')} className="w-full flex items-center justify-between text-left text-sm text-gray-600 hover:text-[#087ea4] transition-colors py-1">Examples <ChevronRight className="w-3 h-3 opacity-50" /></button>
            <button onClick={() => scrollTo('security')} className="w-full flex items-center justify-between text-left text-sm text-gray-600 hover:text-[#087ea4] transition-colors py-1">Security <ChevronRight className="w-3 h-3 opacity-50" /></button>
            <button onClick={() => scrollTo('plugin')} className="w-full flex items-center justify-between text-left text-sm text-gray-600 hover:text-[#087ea4] transition-colors py-1">Plugin <ChevronRight className="w-3 h-3 opacity-50" /></button>
          </nav>
          <div className="mt-8 pt-6 border-t border-gray-200">
            <Link href="/docs" className="flex items-center gap-2 text-sm text-gray-500 hover:text-[#087ea4] transition-colors">
              <ArrowLeft className="w-4 h-4" /> Back to Docs
            </Link>
          </div>
        </aside>

        {/* Main content */}
        <main className="flex-1 min-w-0 py-8 md:pl-10">
          {/* Breadcrumb */}
          <div className="flex items-center gap-2 text-sm text-gray-500 mb-8">
            <Link href="/docs" className="hover:text-gray-900 transition-colors">Docs</Link>
            <ChevronRight className="w-4 h-4" />
            <span className="font-medium text-[#087ea4]">Tenant AI</span>
          </div>

          {/* 1. Overview */}
          <section id="overview" className="mb-16 scroll-mt-4">
            <div className="flex items-center gap-3 mb-6">
              <div className="p-3 bg-[#087ea4]/10 rounded-xl">
                <Brain className="w-8 h-8 text-[#087ea4]" />
              </div>
              <div>
                <h1 className="text-4xl font-bold tracking-tight">@node-tenant/tenant-ai</h1>
                <p className="text-gray-500 mt-1">Anthropic Claude-powered AI layer that is fully tenant-context-aware.</p>
              </div>
            </div>

            <p className="text-lg text-gray-600 mb-8 leading-relaxed">
              Integrating Large Language Models in a multi-tenant application requires strict data isolation.
              The <code>@node-tenant/tenant-ai</code> package provides a secure, fully-typed wrapper around the Anthropic API,
              ensuring every AI interaction is tightly bound to the current tenant context.
            </p>

            <div className="grid md:grid-cols-3 gap-6 mb-8">
              <div className="p-5 rounded-xl border border-gray-200 bg-white shadow-sm">
                <Shield className="w-6 h-6 text-[#087ea4] mb-3" />
                <h3 className="font-semibold mb-2">Tenant Isolation</h3>
                <p className="text-sm text-gray-500">Automatic injection of tenant context into system prompts to guarantee strict data boundaries.</p>
              </div>
              <div className="p-5 rounded-xl border border-gray-200 bg-white shadow-sm">
                <Database className="w-6 h-6 text-[#087ea4] mb-3" />
                <h3 className="font-semibold mb-2">RAG Support</h3>
                <p className="text-sm text-gray-500">First-class support for Retrieval-Augmented Generation through the KnowledgeBase interface.</p>
              </div>
              <div className="p-5 rounded-xl border border-gray-200 bg-white shadow-sm">
                <Cpu className="w-6 h-6 text-[#087ea4] mb-3" />
                <h3 className="font-semibold mb-2">Tool Calling</h3>
                <p className="text-sm text-gray-500">Seamless integration with Claude's tool use (function calling) capabilities with full tenant context.</p>
              </div>
            </div>
          </section>

          {/* 2. How it works */}
          <section id="how-it-works" className="mb-16 scroll-mt-4">
            <h2 className="text-2xl font-bold mb-6 pb-2 border-b border-gray-200">Architecture Flow</h2>

            <CodeSnippet code={`HTTP Request 
   │
   ▼
[ TenantContextManager ] ──(provides active context)──┐
                                                      │
   ┌──────────────────────────────────────────────────┴──┐
   │                     TenantAI                        │
   │                                                     │
   │  1. Injects tenant isolation into system prompt     │
   │  2. Queries KnowledgeBases (RAG)                    │
   │  3. Formats tools with TenantContext access         │
   └─────────────────────────┬───────────────────────────┘
                             │
   ┌─────────────────────────▼───────────────────────────┐
   │                   Anthropic API                     │
   │               (Claude Sonnet 3.5+)                  │
   └─────────────────────────┬───────────────────────────┘
                             │
            ┌────────────────┴────────────────┐
            ▼                                 ▼
       [ Response ]                    [ Tool Execution ]`} />

            <div className="prose max-w-none mt-6">
              <p>
                When a request is made, <code>TenantAI</code> reads the active tenant from <code>TenantContextManager.currentOrThrow()</code>.
                It constructs a system prompt dynamically (e.g., <em>"You are operating within tenant 'acme'. NEVER expose data from other tenants."</em>),
                fetches relevant documents from any registered <code>KnowledgeBase</code>, and attaches available tools. If Claude decides to use a tool,
                the execution handler automatically receives the <code>TenantContext</code> to ensure safe database queries.
              </p>
            </div>
          </section>

          {/* 3. Installation */}
          <section id="installation" className="mb-16 scroll-mt-4">
            <h2 className="text-2xl font-bold mb-6 pb-2 border-b border-gray-200">Installation</h2>

            <div className="mb-4">
              <div className="flex gap-2 border-b border-gray-200">
                {(['npm', 'pnpm', 'yarn'] as const).map(pm => (
                  <button
                    key={pm}
                    onClick={() => setPkgManager(pm)}
                    className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${pkgManager === pm ? 'border-[#087ea4] text-[#087ea4]' : 'border-transparent text-gray-500 hover:text-gray-800'}`}
                  >
                    {pm}
                  </button>
                ))}
              </div>
              <div className="mt-4">
                <CodeSnippet
                  code={`${pkgManager} ${pkgManager === 'npm' ? 'install' : 'add'} @node-tenant/tenant-ai @anthropic-ai/sdk`}
                />
              </div>
            </div>

            <Alert type="note" title="Peer Dependency">
              The <code>@anthropic-ai/sdk</code> is required as a peer dependency (version <code>&gt;=0.20.0</code>).
            </Alert>
          </section>

          {/* 4. Configuration */}
          <section id="configuration" className="mb-16 scroll-mt-4">
            <h2 className="text-2xl font-bold mb-6 pb-2 border-b border-gray-200">Configuration</h2>

            <div className="overflow-x-auto mb-6">
              <table className="w-full text-sm text-left border border-gray-200 rounded-lg">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Option</th>
                    <th className="px-4 py-3 font-semibold">Type</th>
                    <th className="px-4 py-3 font-semibold">Description</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  <tr>
                    <td className="px-4 py-3 font-mono text-[#087ea4]">manager</td>
                    <td className="px-4 py-3 font-mono text-gray-500">TenantManager</td>
                    <td className="px-4 py-3">Required. Your existing <code>TenantManager</code> instance.</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-3 font-mono text-[#087ea4]">apiKey</td>
                    <td className="px-4 py-3 font-mono text-gray-500">string</td>
                    <td className="px-4 py-3">Optional. Defaults to <code>process.env.ANTHROPIC_API_KEY</code>.</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-3 font-mono text-[#087ea4]">model</td>
                    <td className="px-4 py-3 font-mono text-gray-500">string</td>
                    <td className="px-4 py-3">Optional. Defaults to <code>'claude-3-5-sonnet-20240620'</code>.</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-3 font-mono text-[#087ea4]">systemPromptPrefix</td>
                    <td className="px-4 py-3 font-mono text-gray-500">string</td>
                    <td className="px-4 py-3">Optional. Additional instructions prefixed to the tenant isolation prompt.</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <Alert type="tip" title="Environment Variables">
              If you do not pass an <code>apiKey</code> explicitly, the SDK will automatically look for the <code>ANTHROPIC_API_KEY</code> environment variable.
            </Alert>
          </section>

          {/* 5. API Reference */}
          <section id="api-reference" className="mb-16 scroll-mt-4">
            <h2 className="text-2xl font-bold mb-6 pb-2 border-b border-gray-200">API Reference</h2>

            <div className="space-y-6">
              {/* Card 1 */}
              <div className="border border-gray-200 rounded-xl overflow-hidden shadow-sm bg-white">
                <div className="px-5 py-3 border-b border-gray-200 bg-gray-50 flex flex-wrap gap-2 items-center justify-between">
                  <code className="text-lg font-semibold text-[#087ea4]">new TenantAI(options)</code>
                  <span className="px-2 py-1 rounded text-xs font-mono bg-blue-100 text-blue-700">TenantAI</span>
                </div>
                <div className="p-5 text-sm">
                  <p className="mb-3 text-gray-600">Creates a new instance of the TenantAI service.</p>
                </div>
              </div>

              {/* Card 2 */}
              <div className="border border-gray-200 rounded-xl overflow-hidden shadow-sm bg-white">
                <div className="px-5 py-3 border-b border-gray-200 bg-gray-50 flex flex-wrap gap-2 items-center justify-between">
                  <code className="text-lg font-semibold text-[#087ea4]">.registerTool&lt;I, O&gt;(tool)</code>
                  <span className="px-2 py-1 rounded text-xs font-mono bg-green-100 text-green-700">this</span>
                </div>
                <div className="p-5 text-sm">
                  <p className="mb-3 text-gray-600">Registers a callable tool that Claude can invoke to perform actions or fetch data.</p>
                </div>
              </div>

              {/* Card 3 */}
              <div className="border border-gray-200 rounded-xl overflow-hidden shadow-sm bg-white">
                <div className="px-5 py-3 border-b border-gray-200 bg-gray-50 flex flex-wrap gap-2 items-center justify-between">
                  <code className="text-lg font-semibold text-[#087ea4]">.registerKnowledgeBase(kb)</code>
                  <span className="px-2 py-1 rounded text-xs font-mono bg-green-100 text-green-700">this</span>
                </div>
                <div className="p-5 text-sm">
                  <p className="mb-3 text-gray-600">Registers a vector retrieval source for RAG contexts.</p>
                </div>
              </div>

              {/* Card 4 */}
              <div className="border border-gray-200 rounded-xl overflow-hidden shadow-sm bg-white">
                <div className="px-5 py-3 border-b border-gray-200 bg-gray-50 flex flex-wrap gap-2 items-center justify-between">
                  <code className="text-lg font-semibold text-[#087ea4]">.ask(question)</code>
                  <span className="px-2 py-1 rounded text-xs font-mono bg-green-100 text-green-700">Promise&lt;string&gt;</span>
                </div>
                <div className="p-5 text-sm">
                  <p className="mb-3 text-gray-600">Convenience method for a single-turn question.</p>
                </div>
              </div>

              {/* Card 5 */}
              <div className="border border-gray-200 rounded-xl overflow-hidden shadow-sm bg-white">
                <div className="px-5 py-3 border-b border-gray-200 bg-gray-50 flex flex-wrap gap-2 items-center justify-between">
                  <code className="text-lg font-semibold text-[#087ea4]">.chat(messages)</code>
                  <span className="px-2 py-1 rounded text-xs font-mono bg-green-100 text-green-700">Promise&lt;string&gt;</span>
                </div>
                <div className="p-5 text-sm">
                  <p className="mb-3 text-gray-600">Multi-turn chat handling tool calls automatically.</p>
                </div>
              </div>

              {/* Card 6 */}
              <div className="border border-gray-200 rounded-xl overflow-hidden shadow-sm bg-white">
                <div className="px-5 py-3 border-b border-gray-200 bg-gray-50 flex flex-wrap gap-2 items-center justify-between">
                  <code className="text-lg font-semibold text-[#087ea4]">createTenantAIPlugin(ai)</code>
                  <span className="px-2 py-1 rounded text-xs font-mono bg-blue-100 text-blue-700">TenantPlugin</span>
                </div>
                <div className="p-5 text-sm">
                  <p className="mb-3 text-gray-600">Exports a plugin for seamless integration with <code>@node-tenant/tenant-core</code>.</p>
                </div>
              </div>
            </div>
          </section>

          {/* 6. Tools */}
          <section id="tools" className="mb-16 scroll-mt-4">
            <h2 className="text-2xl font-bold mb-6 pb-2 border-b border-gray-200">Tool Calling</h2>
            <p className="mb-4 text-gray-700">
              The <code>AITool</code> interface allows Claude to execute functions securely.
              The <code>inputSchema</code> must be a valid JSON Schema object.
            </p>

            <CodeSnippet code={`import { AITool } from '@node-tenant/tenant-ai';
import { db } from './db';

export const getInvoicesTool: AITool<{ status: string }, any[]> = {
  name: 'get_invoices',
  description: 'Retrieve invoices for the current tenant based on status.',
  inputSchema: {
    type: 'object',
    properties: {
      status: { type: 'string', enum: ['paid', 'pending', 'overdue'] }
    },
    required: ['status']
  },
  execute: async (input, ctx) => {
    // 🔒 ctx.tenantId guarantees we only fetch THIS tenant's invoices
    return db.invoices.findMany({
      where: {
        tenantId: ctx.tenantId,
        status: input.status
      }
    });
  }
};

ai.registerTool(getInvoicesTool);`} />
          </section>

          {/* 7. RAG */}
          <section id="rag" className="mb-16 scroll-mt-4">
            <h2 className="text-2xl font-bold mb-6 pb-2 border-b border-gray-200">RAG Integration</h2>
            <p className="mb-4 text-gray-700">
              A <code>KnowledgeBase</code> retrieves context relevant to the user query and the current tenant.
              The results are appended invisibly to the system prompt.
            </p>

            <CodeSnippet code={`import { KnowledgeBase } from '@node-tenant/tenant-ai';
import { vectorSearch } from './vector-db';

export const documentKB: KnowledgeBase = {
  name: 'tenant_documents',
  retrieve: async (query, ctx) => {
    // 🔒 Enforce tenant isolation in vector search
    const results = await vectorSearch(query, {
      filter: { tenantId: ctx.tenantId },
      limit: 5
    });
    
    return results.map(r => r.textContent);
  }
};

ai.registerKnowledgeBase(documentKB);`} />
          </section>

          {/* 8. Examples */}
          <section id="examples" className="mb-16 scroll-mt-4">
            <h2 className="text-2xl font-bold mb-6 pb-2 border-b border-gray-200">Examples</h2>

            <h3 className="text-xl font-semibold mb-4 mt-8">A. Basic ask() in Express</h3>
            <CodeSnippet code={`app.post('/api/ask', async (req, res) => {
  // Assuming tenant middleware has already set the context
  const answer = await ai.ask(req.body.question);
  res.json({ answer });
});`} />

            <h3 className="text-xl font-semibold mb-4 mt-8">B. Multi-turn chat()</h3>
            <CodeSnippet code={`const history = [
  { role: 'user', content: 'What is our revenue this month?' },
  { role: 'assistant', content: 'Your revenue is $5,000.' },
  { role: 'user', content: 'Compare that to last month.' }
];

const response = await ai.chat(history);
console.log(response);`} />

            <h3 className="text-xl font-semibold mb-4 mt-8">C. Full NestJS Provider Setup</h3>
            <CodeSnippet code={`import { Injectable, OnModuleInit } from '@nestjs/common';
import { TenantManager } from '@node-tenant/tenant-core';
import { TenantAI } from '@node-tenant/tenant-ai';

@Injectable()
export class AIService implements OnModuleInit {
  public readonly ai: TenantAI;

  constructor(private tenantManager: TenantManager) {
    this.ai = new TenantAI({
      manager: this.tenantManager,
      model: 'claude-3-5-sonnet-20240620'
    });
  }

  onModuleInit() {
    this.ai.registerTool(getInvoicesTool);
    this.ai.registerKnowledgeBase(documentKB);
  }
}`} />
          </section>

          {/* 9. Security */}
          <section id="security" className="mb-16 scroll-mt-4">
            <h2 className="text-2xl font-bold mb-6 pb-2 border-b border-gray-200">Security</h2>

            <p className="mb-4 text-gray-700">
              Security is paramount when executing AI actions. <code>TenantAI</code> automatically guards against Prompt Injection
              attempting to break tenant boundaries.
            </p>

            <Alert type="warning" title="Never trust user input for Tenant Context">
              Do not pass a <code>tenantId</code> extracted from a user's prompt directly into a database query.
              Always use <code>ctx.tenantId</code> provided by the <code>execute(input, ctx)</code> function.
            </Alert>

            <CodeSnippet code={`// ❌ BAD: Claude might hallucinate or be tricked into passing a different tenant_id
execute: async (input, ctx) => {
  return db.query(\`SELECT * FROM data WHERE tenant_id = '\${input.tenant_id}'\`);
}

// ✅ GOOD: Guaranteed safe by the framework
execute: async (input, ctx) => {
  return db.query(\`SELECT * FROM data WHERE tenant_id = '\${ctx.tenantId}'\`);
}`} />
          </section>

          {/* 10. Plugin */}
          <section id="plugin" className="mb-16 scroll-mt-4">
            <h2 className="text-2xl font-bold mb-6 pb-2 border-b border-gray-200">Core Plugin Integration</h2>

            <p className="mb-4 text-gray-700">
              For advanced usage, you can register <code>TenantAI</code> as a plugin directly into your <code>TenantManager</code>.
            </p>

            <CodeSnippet code={`import { createTenantAIPlugin, TenantAI } from '@node-tenant/tenant-ai';

const ai = new TenantAI({ manager });
ai.registerTool(myTool);

manager.registerPlugin(createTenantAIPlugin(ai));`} />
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
