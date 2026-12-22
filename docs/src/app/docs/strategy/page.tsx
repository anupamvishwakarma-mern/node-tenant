import Link from "next/link";
import type { Metadata } from "next";
import { About, Theory } from "@/components/About";
import { CodeBlock } from "@/components/CodeBlock";
import { Explain } from "@/components/Explain";
import { strategyExample } from "@/content/snippets";

export const metadata: Metadata = { title: "Which strategy should I choose? — node-tenant" };

const rows: Array<[string, string, string]> = [
  ["tenantId", "One database. Every record has a tenantId field.", "Most apps. Small and medium SaaS."],
  ["schema", "One schema per tenant, inside one SQL database.", "PostgreSQL and SQL Server apps (not MySQL or MongoDB)."],
  ["database", "Every tenant gets its own database, like tenant_acme.", "Big customers who need full separation."],
];

export default function StrategyPage() {
  return (
    <>
      <h1>Which strategy should I choose?</h1>
      <p>A strategy decides how tenant data is kept apart.</p>
      <About page="strategy" />

      <h2 id="compare">The three strategies</h2>
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>Strategy</th><th>What it means</th><th>When to use</th></tr>
          </thead>
          <tbody>
            {rows.map(([name, means, when]) => (
              <tr key={name}><td><code>{name}</code></td><td>{means}</td><td>{when}</td></tr>
            ))}
          </tbody>
        </table>
      </div>

      <p>You set the strategy once, in <code>tenant.js</code>. Every new tenant uses it:</p>
      <CodeBlock title="check.js" code={strategyExample} />
      <Explain>Acme (from the quick start) was created with the strategy from <code>tenant.js</code>.</Explain>
      <p>
        For one database per tenant, see <Link href="/docs/tenant-mongoose#database-per-tenant">tenant-mongoose</Link>.
      </p>

      <p>
        Which strategies you can use depends on your database. MySQL and MongoDB have no <code>schema</code> strategy.
        See the <Link href="/docs/database-support">Database Support</Link> table.
      </p>

      <Theory page="strategy" />

      <p className="!text-lg"><strong>Not sure? Use tenantId. You can change later.</strong></p>
    </>
  );
}
