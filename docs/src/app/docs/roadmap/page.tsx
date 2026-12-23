import Link from "next/link";
import type { Metadata } from "next";
import { ComingSoonBadge } from "@/components/ComingSoon";
import { comingSoon } from "@/content/roadmap";
import { TenantAiCard } from "@/components/TenantAiCard";

export const metadata: Metadata = { title: "Roadmap — node-tenant" };

export default function RoadmapPage() {
  return (
    <>
      <h1>Roadmap / Coming Soon</h1>
      <p>
        These packages are being built. They are <strong>not ready yet</strong> — please don&apos;t install them in
        production. Each one will get the same tests and verified docs as the{" "}
        <Link href="/docs/quick-start">5 stable packages</Link> before it is released.
      </p>

      <h2 id="tenant-ai">Flagship: @node-tenant/ai</h2>
      <TenantAiCard />

      <h2 id="packages">Packages</h2>
      <div className="not-prose mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
        {comingSoon.map((item) => (
          <Link
            key={item.name}
            href={item.preview ?? `/docs/roadmap/${item.name}`}
            className="block rounded-lg border border-gray-200 p-4 hover:border-[#087ea4]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-sm font-bold text-[#087ea4]">@node-tenant/{item.name}</span>
              <ComingSoonBadge />
            </div>
            <p className="mt-2 text-sm leading-relaxed text-gray-600">{item.summary}</p>
          </Link>
        ))}
      </div>
    </>
  );
}
