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
        {/* The sidebar scrolls on its own: it fills the screen below the header (4rem + 1px border),
            and overscroll-contain stops the page from moving when the list reaches its end. */}
        <aside className="sticky top-[calc(4rem+1px)] hidden h-[calc(100dvh-4rem-1px)] w-60 shrink-0 self-start overflow-y-auto overscroll-contain border-r border-gray-200 px-4 py-8 lg:block">
          <nav aria-label="Docs pages">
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
