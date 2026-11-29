import Image from "next/image";
import Link from "next/link";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 w-full border-b border-gray-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
        <Link href="/" className="flex items-center">
          <Image src="/mono.png" alt="node-tenant logo" width={36} height={36} />
          <span className="ml-1 text-lg font-bold tracking-tight text-[#087ea4]">node-</span>
          <span className="text-lg font-bold tracking-tight text-[#417e38]">tenant</span>
        </Link>
        <nav className="flex items-center gap-4 text-sm font-semibold sm:gap-6">
          <Link href="/docs" className="text-gray-700 hover:text-[#087ea4]">
            Docs
          </Link>
          <Link href="/docs/roadmap" className="hidden text-gray-700 hover:text-[#087ea4] sm:inline">
            Roadmap
          </Link>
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
