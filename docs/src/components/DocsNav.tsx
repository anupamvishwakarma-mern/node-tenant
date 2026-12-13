"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { NavGroup } from "@/content/nav";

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
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}
