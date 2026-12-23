import Link from "next/link";
import type { Metadata } from "next";
import { ArrowDown } from "lucide-react";
import { BetaBadge } from "@/components/ComingSoon";
import { tenantAi } from "@/content/tenant-ai";
import { aiPages, betaLinks } from "@/components/AiDocs";

export const metadata: Metadata = {
  title: "@node-tenant/ai (beta) — node-tenant",
  description: "A secure data gateway: your own AI answers questions about one tenant's data, without database access.",
};

const flow = [
  { title: "User asks", detail: "\"How many open orders do we have?\" (tenant acme, found by tenant.middleware())" },
  { title: "Your AI", detail: "Sends a structured question. It has no database access." },
  { title: "@node-tenant/ai gateway", detail: "Checks fields, limits and permissions. Adds tenant acme from the request." },
  { title: "Your database", detail: "Runs a read-only query for acme only" },
  { title: "Answer", detail: "Built only from acme's allowed fields" },
];

export default function TenantAiPage() {
  return (
    <>
      <div className="mb-2 flex flex-wrap gap-2">
        <BetaBadge />
        <span className="rounded-full bg-[#087ea4] px-2.5 py-0.5 text-xs font-semibold text-white">Flagship</span>
      </div>
      <h1>@node-tenant/ai</h1>
      <p>
        <strong>{tenantAi.tagline}</strong> {tenantAi.pitch}
      </p>

      <h2 id="vision">The vision</h2>
      <p>{tenantAi.vision.join(" ")}</p>

      <h2 id="why">Why this matters</h2>
      <p>
        Soon almost every SaaS will want an AI chatbot on its customers&apos; data. Calling an AI model is the small
        part. The hard part: Company A&apos;s chatbot must <strong>never</strong>{" "}see Company B&apos;s data. One
        mistake is a data leak. With @node-tenant/ai, the AI never gets your database. Plain code checks every request, so
        isolation never depends on what the AI says.
      </p>

      <h2 id="how">How it will work</h2>
      <div className="not-prose my-6 flex flex-col items-center gap-2">
        {flow.map((step, i) => (
          <div key={step.title} className="flex w-full flex-col items-center gap-2">
            <div className="w-full max-w-md rounded-lg border border-[#087ea4]/30 bg-[#e6f6fc] px-4 py-3 text-center">
              <div className="text-sm font-bold text-gray-900">{step.title}</div>
              <div className="mt-0.5 text-xs text-gray-600">{step.detail}</div>
            </div>
            {i < flow.length - 1 && <ArrowDown className="h-5 w-5 text-[#087ea4]" aria-hidden />}
          </div>
        ))}
      </div>

      <h2 id="features">What it does</h2>
      <ul>
        {tenantAi.points.map((p) => (
          <li key={p.title}>
            <strong>{p.title}.</strong> {p.text}
          </li>
        ))}
      </ul>

      <h2 id="status">Status</h2>
      <p>
        @node-tenant/ai is a <strong>beta</strong> on npm: <code>npm install @node-tenant/ai@beta</code>. All parts are
        built and tested on MongoDB, SQLite, PostgreSQL, MySQL and SQL Server. The API can still change before 1.0, so
        pin the exact version in production. Read on:
      </p>
      <ul>
        {aiPages.slice(1).map((p) => (
          <li key={p.href}>
            <Link href={p.href}>{p.label}</Link>
          </li>
        ))}
      </ul>
      <h2 id="feedback">Beta feedback</h2>
      <p>Tried it? Your feedback shapes 1.0, even if it did not work for you:</p>
      <ul>
        {betaLinks.map((l) => (
          <li key={l.href}>
            <a href={l.href}>{l.label}</a>
          </li>
        ))}
      </ul>
      <p>
        New to node-tenant? Start with the <Link href="/docs/quick-start">5-Minute Quick Start</Link>. The AI Quick Start
        builds on it.
      </p>
    </>
  );
}
