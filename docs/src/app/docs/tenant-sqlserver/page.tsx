import Link from "next/link";
import type { Metadata } from "next";
import { About, Theory } from "@/components/About";
import { PackagePages } from "@/components/PackagePages";
import { CodeBlock } from "@/components/CodeBlock";
import { Explain } from "@/components/Explain";
import { SqlAdapterReference } from "@/components/SqlAdapterReference";
import { anyMigration, capsSqlServer, installSqlServer, migrateSqlServerSchema, rawSqlServer, setupSqlServer } from "@/content/snippets";

export const metadata: Metadata = {
  title: "tenant-sqlserver — node-tenant",
  description: "SQL Server adapter: tenantId, schema and database strategies, plus migrations.",
};

export default function Page() {
  return (
    <>
      <h1>@node-tenant/tenant-sqlserver</h1>
      <p>
        The SQL Server adapter. It supports all three strategies: <code>tenantId</code>, <code>schema</code> and{" "}
        <code>database</code>. It also runs your <code>.sql</code> migrations once per tenant.
      </p>
      <CodeBlock title="terminal" code={installSqlServer} />
      <Explain>Install the core, this adapter and the <code>mssql</code> driver.</Explain>

      <About page="tenant-sqlserver" />

      <h2 id="setup">Setup</h2>
      <CodeBlock title="tenant.js" code={setupSqlServer} />
      <Explain>
        Only the import and the <code>adapter</code> line are about SQL Server. The rest of your app uses{" "}
        <code>tenant.db()</code> and never changes. See <Link href="/docs/switching-databases">Switching Databases</Link>.
      </Explain>

      <h2 id="connection">Connection string</h2>
      <p>
        Use <code>mssql://user:pass@host:1433/database</code> (<code>sqlserver://</code> works too). Two optional
        settings go after <code>?</code>:
      </p>
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>Setting</th><th>Default</th><th>When to change it</th></tr>
          </thead>
          <tbody>
            <tr><td><code>encrypt=false</code></td><td>encrypted</td><td>Local SQL Server or Docker without TLS.</td></tr>
            <tr><td><code>trustServerCertificate=true</code></td><td>not trusted</td><td>Encrypted, but with a self-signed certificate.</td></tr>
          </tbody>
        </table>
      </div>

      <h2 id="strategies">Strategies</h2>
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>Strategy</th><th>What happens in SQL Server</th></tr>
          </thead>
          <tbody>
            <tr><td><code>tenantId</code></td><td>One database. Every row has a <code>tenant_id</code> column.</td></tr>
            <tr><td><code>schema</code></td><td>One schema per tenant: <code>[tenant_acme]</code>, in the main database.</td></tr>
            <tr><td><code>database</code></td><td>One database per tenant: <code>[tenant_acme]</code>.</td></tr>
          </tbody>
        </table>
      </div>
      <CodeBlock title="sqlserver.js" code={capsSqlServer} />
      <Explain>SQL Server supports every strategy and runs migrations.</Explain>
      <p>
        Not sure which one to pick? See <Link href="/docs/strategy">Which strategy?</Link>
      </p>

      <h2 id="migrations">Migrations</h2>
      <p>Put <code>.sql</code> files in a folder. They run in name order, once per tenant.</p>
      <CodeBlock title="migrations/001_create_invoices.sql" code={anyMigration} />
      <CodeBlock title="migrate.js" code={migrateSqlServerSchema} />
      <Explain>
        Globex got its own schema. The migration ran with that schema as its default, so <code>invoices</code> was
        created as <code>[tenant_globex].[invoices]</code>.
      </Explain>
      <p>
        <strong>No <code>GO</code> lines.</strong> <code>GO</code> is a command of SSMS and sqlcmd, not SQL. Each file
        is sent to SQL Server as one batch.
      </p>

      <h2 id="raw-sql">Your own SQL</h2>
      <p>
        Need a query <code>tenant.db()</code> can&apos;t do? <code>adapter.switchTo(tenant)</code> gives you an{" "}
        <code>mssql</code> ConnectionPool for that tenant.
      </p>
      <CodeBlock title="report.js" code={rawSqlServer} />
      <Explain>
        For a <code>schema</code> tenant the pool is on the main database, so write the schema name in your SQL:{" "}
        <code>[tenant_acme].[invoices]</code>. For a <code>database</code> tenant the pool is already on{" "}
        <code>tenant_acme</code>. For <code>tenantId</code>, your own SQL must filter by tenant itself.
      </Explain>

      <SqlAdapterReference factory="createSqlServerAdapter" urlExample="mssql://user:pass@localhost:1433/myapp?encrypt=false" />

      <h2 id="advanced">Advanced: manual wiring</h2>
      <p>
        The older <code>createSQLServerDatabaseAdapter</code> still works with{" "}
        <code>createTenant(&#123; storage, database &#125;)</code>. Most apps should use{" "}
        <code>createSqlServerAdapter</code> instead.
      </p>

      <Theory page="tenant-sqlserver" />

      <PackagePages pkg="tenant-sqlserver" />
    </>
  );
}
