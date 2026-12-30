import Link from "next/link";
import type { Metadata } from "next";
import { CodeBlock } from "@/components/CodeBlock";
import { Explain } from "@/components/Explain";
import { FlowDiagram } from "@/components/FlowDiagram";
import { AiNext, AiNotice } from "@/components/AiDocs";
import { aiAttack, aiAudit, aiGlobexUser, aiNoTenant } from "@/content/snippets";

export const metadata: Metadata = { title: "AI Security Model — @node-tenant/ai — node-tenant" };

const flow = [
  { title: "Your AI", detail: "untrusted: sends a query plan" },
  { title: "Gateway checks", detail: "fields, limits, permission" },
  { title: "Add tenant", detail: "from the request, never the AI" },
  { title: "Database", detail: "read-only, one tenant" },
  { title: "Filter output", detail: "hide, redact, then audit" },
];

const canSee: Array<[string, string, string]> = [
  ["Models you list in models: [...]", "Yes", "Every other model and collection"],
  ["Normal fields (name, status, total)", "Yes", "Fields named like password, token, secret, apiKey, card, otp, pin, dob, salary"],
  ["Fields you redact", "Masked, hashed or removed", "The real value"],
  ["Rows of the current tenant", "Yes, up to 50 per query", "Rows of any other tenant"],
  ["The tenant field (tenantId)", "No", "It is hidden, and the AI may not filter on it"],
  ["Your database", "No", "Connection string, SQL, Mongo queries, errors from the driver"],
];

const principles: Array<[string, string, string]> = [
  ["S1", "The AI is not a guard", "We treat every AI message as if an attacker wrote it. Plain code makes every decision."],
  ["S2", "The tenant comes from the request", "The tenant comes from tenant.middleware() or runAsTenant(). No tool has a tenantId field."],
  ["S3", "No raw queries", "There is no SQL or Mongo tool. Not even behind a setting."],
  ["S4", "Read-only", "The AI only reads. In production you connect with a database user that can only read."],
  ["S5", "Only what you list", "The AI sees only the models you list. Secret-looking fields are hidden by default."],
  ["S6", "Every plan is checked", "Unknown fields, models or operators are refused. Values go to the database as parameters."],
  ["S7", "Hard limits", "Max 50 rows, 2 joins, 2 group-by fields, 5 seconds. Rate limits per tenant and per user."],
  ["S8", "Same rights as the user", "The AI never sees more than the person who asked. @node-tenant/ai checks the user's permission."],
  ["S9", "Everything is logged", "Every plan, allowed or refused, goes to the audit log. Values are hashed, never stored."],
  ["S10", "Output is filtered", "Hidden and redacted fields are removed before the AI sees the result."],
  ["S11", "Data is only data", "Rows are marked as untrusted data. Text inside a row can't add new tools."],
  ["S12", "Fail closed", "No tenant, no user, or a row of another tenant: the request stops with an error."],
  ["S13", "No secrets anywhere", "No keys or connection strings in prompts, logs or error messages."],
];

const limits: Array<[string, string]> = [
  ["Rows per query", "50 (you can lower it with limits.maxRows)"],
  ["Joins (relations)", "2 levels deep"],
  ["Group-by fields", "2"],
  ["Filters per query", "10"],
  ["Query time", "5 seconds, then TIMEOUT"],
  ["AI rounds per question", "5, then MAX_ITERATIONS"],
  ["Rate limit", "120 queries per tenant and 30 per user, per minute. Kept in memory, per Node process"],
  ["Chat history, pending actions", "Kept in memory by default, per Node process. Pass your own store to share them"],
  ["Personal-data scan (detectPII)", "Pattern matching. It can miss things, so hide private fields too. While on, contains / gt / lt are refused on text fields (allow some with piiSearchable)"],
  ["Soft delete and query middleware", "pre(find) hooks and Prisma extensions do not run. Use rowFilters"],
  ["ORM versions", "Mongoose 7 or later, Prisma 5 or 6. Prisma 7 is not supported yet"],
  ["Tenant strategy", "tenantId only. Not schema or database per tenant"],
  ["Read-only connection", "readOnlyConnection: true is your promise. The gateway can't check it"],
  ["Filters", "AND only. No OR inside one query (the AI can run two queries)"],
  ["Writes", "Off by default. With writes on: one record by id, only after a person approves. Never deletes"],
  ["Free-form SQL", "Not supported, and not planned without database-level protection"],
];

export default function AiSecurityPage() {
  return (
    <>
      <AiNotice />
      <h1>AI Security Model</h1>
      <p>
        This page explains how @node-tenant/ai keeps one tenant&apos;s data away from another tenant&apos;s AI chat. It also
        lists what @node-tenant/ai can&apos;t do. Read it before you go to production.
      </p>

      <h2 id="flow">How a question flows</h2>
      <FlowDiagram steps={flow} />
      <p>Each box is plain code. None of them asks the AI whether something is safe.</p>

      <h2 id="never-gets-db">The AI never gets your database</h2>
      <p>
        Most AI-database tools give the AI a database connection or let it write SQL. A clever prompt can then ask for
        anything. @node-tenant/ai works the other way. The AI gets one tool, <code>query_data</code>. It can only fill in a
        small form: model, fields, filters, sort, limit. The gateway checks the form and builds the query itself.
      </p>

      <h2 id="can-see">What the AI can and can&apos;t see</h2>
      <table>
        <thead>
          <tr>
            <th>Thing</th>
            <th>Can the AI see it?</th>
            <th>Never sees</th>
          </tr>
        </thead>
        <tbody>
          {canSee.map(([thing, yes, never]) => (
            <tr key={thing}>
              <td>{thing}</td>
              <td>{yes}</td>
              <td>{never}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        Run <code>ai.preview()</code> to print this for your own models. See the{" "}
        <Link href="/docs/tenant-ai/quick-start#preview">AI Quick Start</Link>.
      </p>

      <h2 id="attack">Try it: an AI attacks another tenant</h2>
      <p>These examples continue from the AI Quick Start. First give Globex a user to steal:</p>
      <CodeBlock title="globex-user.js" code={aiGlobexUser} />
      <Explain>Globex now has one user, Sam. Acme still has Rahul.</Explain>
      <p>Now pretend the AI was tricked. It sends three plans to read Globex&apos;s users while serving Acme:</p>
      <CodeBlock title="attack.js" code={aiAttack} />
      <Explain>
        Plans 1 and 2 mention the tenant field, so the gateway refused them. Plan 3 is a valid plan. It ran for Acme only,
        so it found no Globex users.
      </Explain>
      <p>With no tenant at all, nothing runs:</p>
      <CodeBlock title="no-tenant.js" code={aiNoTenant} />
      <Explain>@node-tenant/ai never guesses a tenant. No tenant means an error, not &quot;all tenants&quot;.</Explain>
      <p>Every attempt is in the audit log:</p>
      <CodeBlock title="audit.js" code={aiAudit} />
      <Explain>
        The log has the plan shape, the outcome and the error code. Filter values are hashed, so the log holds no
        customer data.
      </Explain>

      <h2 id="principles">The 13 security rules</h2>
      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>Rule</th>
            <th>What it means</th>
          </tr>
        </thead>
        <tbody>
          {principles.map(([id, rule, text]) => (
            <tr key={id}>
              <td>{id}</td>
              <td>
                <strong>{rule}</strong>
              </td>
              <td>{text}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        Our test suite checks these rules on MongoDB, SQLite, PostgreSQL, MySQL and SQL Server. It runs again through
        each AI provider connector.
      </p>

      <h2 id="limits">Limits</h2>
      <p>These are the honest limits. Plan your feature around them.</p>
      <table>
        <thead>
          <tr>
            <th>What</th>
            <th>Limit</th>
          </tr>
        </thead>
        <tbody>
          {limits.map(([what, limit]) => (
            <tr key={what}>
              <td>{what}</td>
              <td>{limit}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2 id="tenant-check">Your app must check the tenant belongs to the user</h2>
      <p>
        @node-tenant/ai trusts the tenant your app found for the request. It can&apos;t know who should see that tenant. That
        part is your app&apos;s job.
      </p>
      <ul>
        <li>
          A subdomain, a path or an <code>x-tenant-id</code> header is not a login. Anyone can type another one.
        </li>
        <li>
          After your login, check that the user belongs to <code>tenant.current()</code>. If not, answer 403. The{" "}
          <Link href="/docs/tenant-ai/quick-start#real-ai">AI Quick Start</Link>{" "}route shows how.
        </li>
        <li>
          For MCP, your <code>authenticate()</code> finds the tenant from the API key, so this is already done there.
        </li>
      </ul>
      <p>
        If this check is missing, an attacker does not need the AI at all. They can open the other tenant&apos;s
        subdomain in your app. The AI then answers for that tenant too.
      </p>

      <h2 id="provider">Your data goes to your AI provider</h2>
      <p>
        Be clear about this with your customers. @node-tenant/ai keeps tenants apart. It does <strong>not</strong>{" "}keep data
        away from the AI you choose. The rows the AI reads are sent to that AI&apos;s company (OpenAI, Anthropic,
        Google, ...) as part of the chat.
      </p>
      <ul>
        <li>Only allowed fields are sent. Hidden and redacted values never leave your server.</li>
        <li>Turn on <code>detectPII</code> to replace emails, phone numbers and card numbers inside free text.</li>
        <li>Read your provider&apos;s data rules. Check how long they keep data and whether they train on it.</li>
        <li>Need data to stay in your building? Use a local model. See <Link href="/docs/tenant-ai/providers">AI providers</Link>.</li>
        <li>Tell your customers which provider you use, for example in your privacy policy.</li>
      </ul>
      <AiNext current="/docs/tenant-ai/security" />
    </>
  );
}
