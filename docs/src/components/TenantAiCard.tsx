import Link from "next/link";
import { ArrowRight, Sparkles } from "lucide-react";
import { tenantAi } from "@/content/tenant-ai";
import { ComingSoonBadge } from "./ComingSoon";

/** Highlighted card for the future flagship package. */
export function TenantAiCard() {
  return (
    <div className="not-prose rounded-2xl border-2 border-[#087ea4] bg-gradient-to-br from-[#e6f6fc] via-white to-[#eff7ee] p-6 shadow-sm sm:p-8">
      <div className="flex flex-wrap items-center gap-3">
        <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-[#087ea4] text-white">
          <Sparkles className="h-5 w-5" aria-hidden />
        </span>
        <span className="font-mono text-lg font-bold text-gray-900">@node-tenant/{tenantAi.name}</span>
        <ComingSoonBadge />
        <span className="rounded-full bg-[#087ea4] px-2.5 py-0.5 text-xs font-semibold text-white">Flagship</span>
      </div>
      <p className="mt-4 text-lg font-semibold text-gray-900">
        {tenantAi.name} — {tenantAi.tagline}
      </p>
      <p className="mt-2 leading-relaxed text-gray-700">{tenantAi.pitch}</p>
      <p className="mt-2 leading-relaxed text-gray-700">
        <strong>The vision:</strong> {tenantAi.vision.join(" ")}
      </p>
      <ul className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {tenantAi.points.map((p) => (
          <li key={p.title} className="rounded-lg border border-gray-200 bg-white/80 p-3">
            <div className="text-sm font-bold text-gray-900">{p.title}</div>
            <div className="mt-1 text-sm text-gray-600">{p.text}</div>
          </li>
        ))}
      </ul>
      <Link
        href="/docs/tenant-ai"
        className="mt-5 inline-flex items-center font-semibold text-[#087ea4] hover:underline"
      >
        Read the vision <ArrowRight className="ml-1 h-4 w-4" aria-hidden />
      </Link>
    </div>
  );
}
