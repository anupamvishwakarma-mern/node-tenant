import Link from "next/link";
import type { Metadata } from "next";
import { ArrowDown } from "lucide-react";
import { ComingSoonBadge } from "@/components/ComingSoon";
import { tenantAi } from "@/content/tenant-ai";

export const metadata: Metadata = {
  title: "tenant-ai (coming soon) — node-tenant",
  description: "A tenant-aware AI chat layer: every AI tool call and retrieval is automatically isolated per tenant.",
};

const flow = [
  { title: "User asks", detail: "\"How many open orders do we have?\" (x-tenant-id: acme)" },
  { title: "tenant.middleware()", detail: "Finds the tenant → acme" },
  { title: "tenant-ai", detail: "Chat runs inside acme's tenant context" },
  { title: "Tools + search", detail: "Every query is filtered to acme, e.g. by tenantIdPlugin" },
  { title: "Answer", detail: "Built only from acme's data" },
];

export default function TenantAiPage() {
  return (
    <>
      <div className="mb-2 flex flex-wrap gap-2">
        <ComingSoonBadge />
        <span className="rounded-full bg-[#087ea4] px-2.5 py-0.5 text-xs font-semibold text-white">Flagship</span>
      </div>
      <h1>@node-tenant/tenant-ai</h1>
      <p>
        <strong>{tenantAi.tagline}</strong> {tenantAi.pitch}
      </p>

      <h2 id="vision">The vision</h2>
      <p>{tenantAi.vision.join(" ")}</p>

      <h2 id="why">Why this matters</h2>
      <p>
        Soon almost every SaaS will want an AI chatbot on its customers&apos; data. Calling an AI model is the small
        part. The hard part: Company A&apos;s chatbot must <strong>never</strong>{" "}see Company B&apos;s data. One
        mistake is a data leak. tenant-ai uses the same tenant isolation that already protects your API.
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

      <h2 id="features">Planned features</h2>
      <ul>
        {tenantAi.points.map((p) => (
          <li key={p.title}>
            <strong>{p.title}.</strong> {p.text}
          </li>
        ))}
      </ul>

      <h2 id="status">Status</h2>
      <p>
        tenant-ai is <strong>not released</strong>. Its API is not final, so there is no code to copy yet. It will build
        on the stable packages. Start with the <Link href="/docs/quick-start">5-Minute Quick Start</Link>{" "}
        today. Your app will be ready for tenant-ai when it arrives.
      </p>
    </>
  );
}
