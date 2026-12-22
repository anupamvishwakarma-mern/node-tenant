import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Markdown } from "@/components/Markdown";
import { PackagePager } from "@/components/PackagePages";
import { packagePages } from "@/content/package-nav";
import { packagePageParams, readPackagePage } from "@/content/package-pages";

type Props = { params: Promise<{ pkg: string; page: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return packagePageParams();
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { pkg, page } = await params;
  return { title: `${pkg}: ${packagePages.find((p) => p.slug === page)?.label} — node-tenant` };
}

export default async function Page({ params }: Props) {
  const { pkg, page } = await params;
  if (!packagePageParams().some((p) => p.pkg === pkg && p.page === page)) notFound();
  return (
    <>
      <p className="!mt-0 text-sm"><Link href={`/docs/${pkg}`}>{pkg}</Link></p>
      <Markdown source={readPackagePage(pkg, page)} pkg={pkg} />
      <PackagePager pkg={pkg} page={page} />
    </>
  );
}
