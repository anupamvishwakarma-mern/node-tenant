import Image from "next/image";
import Link from "next/link";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 w-full border-b border-gray-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
        <Link href="/" className="flex items-center">
          <Image src="/mono.png" alt="node-tenant logo" width={36} height={36} />
          <span className="text-lg font-bold tracking-tight text-[#087ea4]">node-</span>
          <span className="text-lg font-bold tracking-tight text-[#417e38]">tenant</span>
        </Link>
        <nav className="flex items-center gap-4 text-sm font-semibold sm:gap-6">
          <Link href="/docs" className="text-gray-700 hover:text-[#087ea4]">
            Docs
          </Link>
          <Link href="/docs/roadmap" className="hidden text-gray-700 hover:text-[#087ea4] sm:inline">
            Roadmap
          </Link>
          <a
            href="https://github.com/anupamvishwakarma-mern/node-tenant"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-gray-700 hover:text-[#087ea4]"
          >
            <svg viewBox="0 0 16 16" className="h-5 w-5 fill-current" aria-hidden="true">
              <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
            </svg>
            <span className="sr-only sm:not-sr-only">GitHub</span>
          </a>
          <Link
            href="/docs/quick-start"
            className="rounded-md bg-[#087ea4] px-3 py-2 text-white hover:bg-[#066787] sm:px-4"
          >
            Quick Start
          </Link>
        </nav>
      </div>
    </header>
  );
}
