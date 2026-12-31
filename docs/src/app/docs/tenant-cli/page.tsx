import type { Metadata } from "next";
import { ComingSoonPage } from "@/components/ComingSoon";

export const metadata: Metadata = {
  title: "tenant-cli (coming soon) — node-tenant",
  alternates: { canonical: "/docs/roadmap/tenant-cli" },
};

// OPTIONAL package — not ready yet. Old URL kept so existing links still work.
export default function Page() {
  return <ComingSoonPage name="tenant-cli" />;
}
