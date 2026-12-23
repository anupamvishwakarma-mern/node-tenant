import Link from "next/link";
import { packagePages } from "@/content/package-nav";

const about: Record<string, string> = {
  "getting-started": "Install it and run a first example, step by step.",
  concepts: "Strategies, tenant context and the life of a tenant.",
  guides: "Real tasks with code you can copy.",
  configuration: "Every option, its default and its meaning.",
  api: "Every function, with what it takes and returns.",
  production: "Security, testing, performance and limits.",
  troubleshooting: "Error messages, their causes and the fix.",
};

/** Links from a package page to its detail pages. */
export function PackagePages({ pkg }: { pkg: string }) {
  return (
    <>
      <h2 id="more">Learn more</h2>
      <ul>
        {packagePages.map(({ slug, label }) => (
          <li key={slug}>
            <Link href={`/docs/${pkg}/${slug}`}>{label}</Link>: {about[slug]}
          </li>
        ))}
      </ul>
    </>
  );
}

/** Previous / next links at the end of a detail page. */
export function PackagePager({ pkg, page }: { pkg: string; page: string }) {
  const i = packagePages.findIndex((p) => p.slug === page);
  const previous = packagePages[i - 1];
  const next = packagePages[i + 1];
  return (
    <nav aria-label="Previous and next page" className="mt-12 flex justify-between gap-4 border-t border-gray-200 pt-6 text-sm">
      <Link href={previous ? `/docs/${pkg}/${previous.slug}` : `/docs/${pkg}`}>← {previous?.label ?? pkg}</Link>
      {next && <Link href={`/docs/${pkg}/${next.slug}`}>{next.label} →</Link>}
    </nav>
  );
}
