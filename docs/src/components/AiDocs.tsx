import Link from "next/link";
import { BetaBadge } from "@/components/ComingSoon";

/** The @node-tenant/ai docs pages, in reading order. Also used by nav.ts. */
export const aiPages = [
  { href: "/docs/tenant-ai", label: "Overview" },
  { href: "/docs/tenant-ai/quick-start", label: "AI Quick Start" },
  { href: "/docs/tenant-ai/security", label: "AI Security Model" },
  { href: "/docs/tenant-ai/features", label: "Hide, redact, definitions, knowledge, writes" },
  { href: "/docs/tenant-ai/providers", label: "AI providers and MCP" },
  { href: "/docs/tenant-ai/production", label: "Production checklist" },
];

/** Shown at the top of every @node-tenant/ai page while the package is a beta. */
export function AiNotice() {
  return (
    <div className="not-prose mb-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      <div className="mb-1">
        <BetaBadge />
      </div>
      @node-tenant/ai is a <strong>beta</strong>: install it with <code>npm install @node-tenant/ai@beta</code>. The API can
      still change before 1.0, so pin the exact version in production. The code on this page runs in our test suite on a
      real MongoDB.
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 font-semibold">
        {betaLinks.map((l) => (
          <a key={l.href} href={l.href} className="text-amber-900 underline hover:text-amber-700">
            {l.label}
          </a>
        ))}
      </div>
    </div>
  );
}

const repo = "https://github.com/anupamvishwakarma-mern/node-tenant";

/** Where beta users send feedback. Also linked from packages/tenant-ai/README.md and .github/ISSUE_TEMPLATE/config.yml. */
export const betaLinks = [
  { label: "💬 Tried it? Share feedback (3 min)", href: `${repo}/discussions/new?category=beta-feedback` },
  { label: "🐞 Report a bug", href: `${repo}/issues/new?template=ai-beta-bug.yml` },
  { label: "🔒 Security problem? Report privately", href: `${repo}/security/advisories/new` },
];

/** "Next page" link at the bottom of a @node-tenant/ai page. */
export function AiNext({ current }: { current: string }) {
  const i = aiPages.findIndex((p) => p.href === current);
  const next = aiPages[i + 1];
  if (!next) return null;
  return (
    <p className="mt-10 border-t border-gray-200 pt-4">
      Next: <Link href={next.href}>{next.label} →</Link>
    </p>
  );
}

/** The terms every @node-tenant/ai page uses. */
export const aiTerms: Array<[string, string]> = [
  ["LLM / AI model", "The AI that reads text and writes answers, e.g. GPT, Claude or Gemini."],
  ["Gateway", "@node-tenant/ai. It stands between the AI and your database and checks everything."],
  ["Query plan", "A small JSON object the AI sends: which model, which fields, which filters."],
  ["Tool", "A function the AI may ask to call. @node-tenant/ai gives it one: query_data."],
  ["Redact", "Replace a value before the AI sees it, e.g. an email becomes [redacted]."],
  ["Audit log", "A list of every AI request, saved in your tenant storage."],
];
