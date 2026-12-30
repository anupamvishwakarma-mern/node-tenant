import Link from "next/link";
import type { Metadata } from "next";
import { CodeBlock } from "@/components/CodeBlock";
import { Explain } from "@/components/Explain";
import { AiNotice } from "@/components/AiDocs";
import { aiProduction } from "@/content/snippets";

export const metadata: Metadata = { title: "Production checklist — @node-tenant/ai — node-tenant" };

const checklist: Array<[string, string]> = [
  ["User belongs to the tenant", "After login, check req.user belongs to tenant.current(). Else 403. A subdomain or header is not a login."],
  ["Read-only database user", "Connect the AI models with a user that can only read. Set readOnlyConnection: true."],
  ["Check ai.preview()", "Read it line by line. Hide or redact anything the AI should not see."],
  ["Soft delete", "Deleted rows stay visible unless you set rowFilters: query middleware does not run."],
  ["Second approver", "If the person asking must not approve their own change, set writes.allowSelfApproval: false."],
  ["User from your login", "Build the user object (id, permission) from your session or token. Never from the request body or the question."],
  ["Right permission", "Give each user the lowest permission they need. The AI gets the same rights."],
  ["Audit hash key", "Set auditHashKey from an environment variable. Keep it secret and stable."],
  ["Redact personal data", "Redact emails and phones you don't need. Turn on detectPII for free text."],
  ["Provider terms", "Check your AI provider's data rules. Tell your customers which provider you use."],
  ["API keys in env vars", "Keep AI keys out of your code, logs and prompts."],
  ["Rate limits", "Limits are kept per Node process. With many servers, also limit at your load balancer."],
  ["Writes", "Leave writes off unless you need them. If on, show every pending action to a person, and pass writes.models: models on a connection that can write."],
  ["MCP endpoint", "authenticate() checks the key on every request. Set allowedOrigins. Give keys the tenant-ai:read scope only."],
  ["Shared stores", "With many servers, pass your own history and writes.store, so every server sees the same data."],
  ["Error messages", "Send err.code to the browser, not err.message or a stack trace."],
  ["Watch the audit log", "Look for many rejected plans from one user. It can mean someone is probing."],
];

export default function AiProductionPage() {
  return (
    <>
      <AiNotice />
      <h1>Production checklist</h1>
      <p>Go through every line before real customers use your AI chat.</p>

      <h2 id="setup">A production setup</h2>
      <CodeBlock title="ai.js" code={aiProduction} />
      <Explain>
        The AI models use a separate, read-only connection. With <code>NODE_ENV=production</code>,{" "}
        <code>createTenantAI()</code> refuses to start unless you set <code>readOnlyConnection: true</code>.
      </Explain>
      <p>
        A read-only MongoDB user has the <code>read</code> role on your database. On PostgreSQL or MySQL, grant only{" "}
        <code>SELECT</code>. The database then blocks writes even if every other check failed.
      </p>

      <h2 id="checklist">Checklist</h2>
      <table>
        <thead>
          <tr>
            <th>Done?</th>
            <th>Item</th>
            <th>Why</th>
          </tr>
        </thead>
        <tbody>
          {checklist.map(([item, why]) => (
            <tr key={item}>
              <td>☐</td>
              <td>
                <strong>{item}</strong>
              </td>
              <td>{why}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        Not sure about a rule? Read the <Link href="/docs/tenant-ai/security">AI Security Model</Link> again.
      </p>
    </>
  );
}
