import { SiteHeader } from "@/components/SiteHeader";
import { DocsNav } from "@/components/DocsNav";
import { MobileDocsNav } from "@/components/MobileDocsNav";
import { docsNav } from "@/content/nav";

export default function DocsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-white">
      <SiteHeader />
      <MobileDocsNav groups={docsNav} />
      <div className="mx-auto flex w-full max-w-7xl flex-1">
        <aside className="hidden w-60 shrink-0 border-r border-gray-200 px-4 py-8 lg:block">
          <nav aria-label="Docs pages" className="sticky top-24">
            <DocsNav groups={docsNav} />
          </nav>
        </aside>
        <main className="min-w-0 flex-1 px-4 py-8 sm:px-8 lg:px-12">
          <article className="docs-prose mx-auto max-w-3xl">{children}</article>
        </main>
      </div>
    </div>
  );
}
