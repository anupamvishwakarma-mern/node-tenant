"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { NavGroup } from "@/content/nav";
import { packagePages } from "@/content/package-nav";

/** The docs page list, shared by the desktop sidebar and the mobile menu. Highlights the current page. */
export function DocsNav({ groups, onNavigate }: { groups: NavGroup[]; onNavigate?: () => void }) {
  const pathname = usePathname();

  return (
    <div className="space-y-6 text-sm">
      {groups.map((group) => (
        <div key={group.title}>
          <div className="mb-2 text-xs font-bold uppercase tracking-wide text-gray-500">{group.title}</div>
          <ul className="space-y-1">
            {group.items.map((item) => {
              const current = item.href === pathname;
              // The detail pages of a package show only while you read that package.
              const open = group.title === "Packages" && (current || pathname.startsWith(`${item.href}/`));
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={current ? "page" : undefined}
                    className={
                      "flex items-center justify-between rounded px-2 py-1.5 hover:bg-[#e6f6fc] hover:text-[#087ea4] lg:py-1 " +
                      (current ? "bg-[#e6f6fc] font-semibold text-[#087ea4]" : "text-gray-700")
                    }
                  >
                    <span>{item.label}</span>
                    {item.badge && (
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                        {item.badge}
                      </span>
                    )}
                  </Link>
                  {open && (
                    <ul className="ml-3 mt-1 space-y-1 border-l border-gray-200 pl-2">
                      {packagePages.map(({ slug, label }) => {
                        const href = `${item.href}/${slug}`;
                        const here = href === pathname;
                        return (
                          <li key={slug}>
                            <Link
                              href={href}
                              onClick={onNavigate}
                              aria-current={here ? "page" : undefined}
                              className={
                                "block rounded px-2 py-1.5 hover:bg-[#e6f6fc] hover:text-[#087ea4] lg:py-1 " +
                                (here ? "bg-[#e6f6fc] font-semibold text-[#087ea4]" : "text-gray-600")
                              }
                            >
                              {label}
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}
