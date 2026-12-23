import Link from "next/link";
import type { Metadata } from "next";
import { About, Theory } from "@/components/About";
import { PackagePages } from "@/components/PackagePages";
import { CodeBlock } from "@/components/CodeBlock";
import { Explain } from "@/components/Explain";
import { SqlAdapterReference } from "@/components/SqlAdapterReference";
import { anyMigration, capsMysql, installMysql, migrateMysqlDatabase, rawMysql, setupMysql, unsupportedStrategy } from "@/content/snippets";

export const metadata: Metadata = {
  title: "tenant-mysql — node-tenant",
  description: "MySQL adapter: tenantId and database strategies, plus migrations.",
};

export default function Page() {
  return (
    <>
      <h1>@node-tenant/tenant-mysql</h1>
      <p>
        The MySQL adapter. It supports the <code>tenantId</code> and <code>database</code> strategies. It also runs
        your <code>.sql</code> migrations once per tenant.
      </p>
      <CodeBlock title="terminal" code={installMysql} />
      <Explain>Install the core, this adapter and the <code>mysql2</code> driver.</Explain>

      <About page="tenant-mysql" />

      <h2 id="setup">Setup</h2>
      <CodeBlock title="tenant.js" code={setupMysql} />
      <Explain>
        Only the import and the <code>adapter</code> line are about MySQL. The rest of your app uses{" "}
        <code>tenant.db()</code> and never changes. See <Link href="/docs/switching-databases">Switching Databases</Link>.
      </Explain>

      <h2 id="strategies">Strategies</h2>
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>Strategy</th><th>What happens in MySQL</th></tr>
          </thead>
          <tbody>
            <tr><td><code>tenantId</code></td><td>One database. Every row has a <code>tenant_id</code> column.</td></tr>
            <tr><td><code>schema</code></td><td>Not supported. In MySQL a schema <em>is</em> a database, so use <code>database</code>.</td></tr>
            <tr><td><code>database</code></td><td>One database per tenant: <code>tenant_acme</code>. The connection user needs the <code>CREATE</code> and <code>DROP</code> privileges.</td></tr>
          </tbody>
        </table>
      </div>
      <CodeBlock title="mysql.js" code={capsMysql} />
      <Explain>MySQL has no separate schemas, so &quot;schema&quot; is false.</Explain>
      <CodeBlock title="tenant.js" code={unsupportedStrategy} />
      <Explain>
        Asking for <code>schema</code> stops the app at startup with a clear message. It never fails later, in the
        middle of a query.
      </Explain>

      <h2 id="migrations">Migrations</h2>
      <p>Put <code>.sql</code> files in a folder. They run in name order, once per tenant.</p>
      <CodeBlock title="migrations/001_create_invoices.sql" code={anyMigration} />
      <CodeBlock title="migrate.js" code={migrateMysqlDatabase} />
      <Explain>
        Globex got its own database, and the invoices table was created inside it. <code>migrateAll()</code> does the
        same for every tenant and skips files that already ran.
      </Explain>

      <h2 id="raw-sql">Your own SQL</h2>
      <p>
        Need a query <code>tenant.db()</code> can&apos;t do? <code>adapter.switchTo(tenant)</code> gives you a{" "}
        <code>mysql2/promise</code> Pool for that tenant.
      </p>
      <CodeBlock title="report.js" code={rawMysql} />
      <Explain>
        For a <code>database</code> tenant the pool is connected to <code>tenant_acme</code>, so plain table names work.
        For <code>tenantId</code> you get the shared pool, so your own SQL must filter by tenant itself.
      </Explain>

      <SqlAdapterReference factory="createMysqlAdapter" urlExample="mysql://user:pass@localhost:3306/myapp" />

      <h2 id="advanced">Advanced: manual wiring</h2>
      <p>
        The older <code>createMySQLDatabaseAdapter</code> also plugs into{" "}
        <code>createTenant(&#123; storage, database &#125;)</code>. Its{" "}
        <code>switchTenant()</code>, <code>migrateTenant()</code> and <code>seedTenant()</code> need version 0.2.2 or
        newer. Most apps should use <code>createMysqlAdapter</code>{" "}
        instead.
      </p>

      <Theory page="tenant-mysql" />

      <PackagePages pkg="tenant-mysql" />
    </>
  );
}
