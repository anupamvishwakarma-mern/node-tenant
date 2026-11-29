import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { docsNav } from "@/content/nav";

export default function DocsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-white">
      <SiteHeader />
      <div className="mx-auto flex w-full max-w-7xl flex-1">
        <aside className="hidden w-60 shrink-0 border-r border-gray-200 px-4 py-8 lg:block">
          <nav className="sticky top-24 space-y-6 text-sm">
            {docsNav.map((group) => (
              <div key={group.title}>
                <div className="mb-2 text-xs font-bold uppercase tracking-wide text-gray-500">{group.title}</div>
                <ul className="space-y-1">
                  {group.items.map((item) => (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        className="flex items-center justify-between rounded px-2 py-1 text-gray-700 hover:bg-[#e6f6fc] hover:text-[#087ea4]"
                      >
                        <span>{item.label}</span>
                        {item.badge && (
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                            {item.badge}
                          </span>
                        )}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </aside>
        <main className="min-w-0 flex-1 px-4 py-8 sm:px-8 lg:px-12">
          <article className="docs-prose mx-auto max-w-3xl">{children}</article>
        </main>
      </div>
    </div>
  );
}
