import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ComingSoonPage } from "@/components/ComingSoon";
import { comingSoon } from "@/content/roadmap";

export const dynamicParams = false;

export function generateStaticParams() {
  return comingSoon.map((item) => ({ name: item.name }));
}

export async function generateMetadata({ params }: { params: Promise<{ name: string }> }): Promise<Metadata> {
  const { name } = await params;
  return { title: `${name} (coming soon) — node-tenant` };
}

export default async function Page({ params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  if (!comingSoon.some((i) => i.name === name)) notFound();
  return <ComingSoonPage name={name} />;
}
