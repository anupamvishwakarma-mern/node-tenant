"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { DocsNav } from "@/components/DocsNav";
import type { NavGroup } from "@/content/nav";

/** Below the `lg` breakpoint the sidebar is hidden: this bar opens the same page list in a drawer. */
export function MobileDocsNav({ groups }: { groups: NavGroup[] }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const openButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const current = groups.flatMap((g) => g.items).find((i) => i.href === pathname || (i.href !== "/docs" && pathname.startsWith(`${i.href}/`)));

  useEffect(() => {
    if (!open) return;
    // Keep the page behind the drawer still, move focus into it, and close on Escape.
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButton.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    const button = openButton.current;
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKey);
      button?.focus();
    };
  }, [open]);

  return (
    <div className="sticky top-16 z-30 border-b border-gray-200 bg-white/95 backdrop-blur lg:hidden">
      <button
        ref={openButton}
        type="button"
        onClick={() => setOpen(true)}
        aria-expanded={open}
        aria-controls="mobile-docs-nav"
        className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm sm:px-6"
      >
        <Menu className="h-5 w-5 shrink-0 text-gray-700" aria-hidden="true" />
        <span className="font-semibold text-gray-900">Menu</span>
        {current && <span className="truncate text-gray-500">/ {current.label}</span>}
      </button>

      {/* Portal to <body>: the bar's backdrop-blur would otherwise trap the fixed drawer inside the bar. */}
      {open && createPortal(
        <div className="fixed inset-0 z-50 lg:hidden" id="mobile-docs-nav" role="dialog" aria-modal="true" aria-label="Docs pages">
          <button
            type="button"
            aria-label="Close menu"
            tabIndex={-1}
            className="absolute inset-0 bg-black/40"
            onClick={() => setOpen(false)}
          />
          <nav className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-white shadow-xl">
            <div className="flex h-14 shrink-0 items-center justify-between border-b border-gray-200 px-4">
              <span className="text-sm font-bold text-gray-900">Docs</span>
              <button
                ref={closeButton}
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close menu"
                className="rounded p-1.5 text-gray-600 hover:bg-gray-100 hover:text-gray-900"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-4 py-5">
              <DocsNav groups={groups} onNavigate={() => setOpen(false)} />
            </div>
          </nav>
        </div>,
        document.body,
      )}
    </div>
  );
}
