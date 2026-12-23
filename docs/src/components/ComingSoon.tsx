import Link from "next/link";
import { Clock, FlaskConical } from "lucide-react";
import { comingSoon } from "@/content/roadmap";

export function ComingSoonBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
      <Clock className="h-3 w-3" aria-hidden /> Coming soon
    </span>
  );
}

/** Badge for a package that is on npm as a beta (`beta` tag). */
export function BetaBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-2.5 py-0.5 text-xs font-semibold text-violet-800">
      <FlaskConical className="h-3 w-3" aria-hidden /> Beta
    </span>
  );
}

/** Full page for an OPTIONAL package that is not ready yet. */
export function ComingSoonPage({ name }: { name: string }) {
  const item = comingSoon.find((i) => i.name === name);
  if (!item) throw new Error(`Unknown roadmap package: ${name}`);
  return (
    <>
      <div className="mb-2">
        <ComingSoonBadge />
      </div>
      <h1>@node-tenant/{item.name}</h1>
      <p>{item.summary}</p>
      <h2>What it will do</h2>
      <ul>
        {item.details.map((d) => (
          <li key={d}>{d}</li>
        ))}
      </ul>
      <h2>Status</h2>
      <p>
        This package is <strong>not ready yet</strong>. Please don&apos;t install it in production — it will get the
        same tests and verified docs as the stable packages before it is released.
      </p>
      <p>
        Today, use the stable Express + MongoDB setup: <Link href="/docs/quick-start">5-Minute Quick Start</Link>. See
        everything planned on the <Link href="/docs/roadmap">roadmap</Link>.
      </p>
    </>
  );
}
