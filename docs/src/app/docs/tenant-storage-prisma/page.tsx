import type { Metadata } from "next";
import { ComingSoonPage } from "@/components/ComingSoon";

export const metadata: Metadata = { title: "tenant-storage-prisma (coming soon) — node-tenant" };

// OPTIONAL package — not ready yet. Old URL kept so existing links still work.
export default function Page() {
  return <ComingSoonPage name="tenant-storage-prisma" />;
}
