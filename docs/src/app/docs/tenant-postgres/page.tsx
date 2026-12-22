import Link from "next/link";
import type { Metadata } from "next";
import { About, Theory } from "@/components/About";
import { PackagePages } from "@/components/PackagePages";
import { CodeBlock } from "@/components/CodeBlock";
import { Explain } from "@/components/Explain";
import { VideoWalkthrough } from "@/components/VideoWalkthrough";
import { SqlAdapterReference } from "@/components/SqlAdapterReference";
import { anyMigration, capsPostgres, dataApi, installPostgres, migrateSchema, rawPostgres, setupPostgres } from "@/content/snippets";

export const metadata: Metadata = {
  title: "tenant-postgres — node-tenant",
  description: "PostgreSQL adapter: tenantId, schema and database strategies, plus migrations.",
};

export default function Page() {
  return (
    <>
      <h1>@node-tenant/tenant-postgres</h1>
      <p>
        The PostgreSQL adapter. It supports all three strategies: <code>tenantId</code>, <code>schema</code> and{" "}
        <code>database</code>. It also runs your <code>.sql</code> migrations once per tenant.
      </p>
      <CodeBlock title="terminal" code={installPostgres} />
      <Explain>Install the core, this adapter and the <code>pg</code> driver.</Explain>

      <About page="tenant-postgres" />

      <h2 id="video">Video walkthrough</h2>
      <p>
        Watch a full tenant-postgres setup in VS Code, step by step. Available in English and Hindi.
      </p>
      <VideoWalkthrough
        videos={[
          { label: "English", id: "T5Pnk-FGFEc", title: "tenant-postgres setup (English)", lang: "en" },
          { label: "हिंदी (Hindi)", id: "_ggQPFpq79c", title: "tenant-postgres setup (Hindi)", lang: "hi" },
        ]}
      />

      <h2 id="setup">Setup</h2>
      <CodeBlock title="tenant.js" code={setupPostgres} />
      <Explain>
        Only the import and the <code>adapter</code> line are about PostgreSQL. The rest of your app uses{" "}
        <code>tenant.db()</code> and never changes. See <Link href="/docs/switching-databases">Switching Databases</Link>.
      </Explain>

      <h2 id="strategies">Strategies</h2>
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>Strategy</th><th>What happens in PostgreSQL</th></tr>
          </thead>
          <tbody>
            <tr><td><code>tenantId</code></td><td>One database. Every row has a <code>tenant_id</code> column.</td></tr>
            <tr><td><code>schema</code></td><td>One schema per tenant: <code>tenant_acme</code>. Queries use a pool with <code>search_path</code> set to that schema.</td></tr>
            <tr><td><code>database</code></td><td>One database per tenant: <code>CREATE DATABASE tenant_acme TEMPLATE template1</code>.</td></tr>
          </tbody>
        </table>
      </div>
      <CodeBlock title="postgres.js" code={capsPostgres} />
      <Explain>PostgreSQL supports every strategy and runs migrations.</Explain>
      <p>
        Not sure which one to pick? See <Link href="/docs/strategy">Which strategy?</Link>
      </p>

      <h2 id="data">Your data: tenant.db()</h2>
      <CodeBlock title="notes.js" code={dataApi} />
      <Explain>
        Acme saved one note. The <code>notes</code> table was created on first use, and the count only looked at
        Acme&apos;s rows.
      </Explain>

      <h2 id="migrations">Migrations</h2>
      <p>Put <code>.sql</code> files in a folder. They run in name order, once per tenant.</p>
      <CodeBlock title="migrations/001_create_invoices.sql" code={anyMigration} />
      <CodeBlock title="migrate.js" code={migrateSchema} />
      <Explain>
        Globex got its own schema, and the invoices table was created inside it. A second run skips files that
        already ran.
      </Explain>

      <h2 id="raw-sql">Your own SQL</h2>
      <p>
        Need a query <code>tenant.db()</code> can&apos;t do? <code>adapter.switchTo(tenant)</code> gives you a{" "}
        <code>pg</code> Pool for that tenant.
      </p>
      <CodeBlock title="report.js" code={rawPostgres} />
      <Explain>
        For a <code>schema</code> tenant the pool already points at <code>tenant_acme</code>, so plain table names
        work (here, the invoices table from the migration above). For <code>tenantId</code> you get the shared pool, so
        your own SQL must filter by tenant itself.
      </Explain>

      <SqlAdapterReference factory="createPostgresAdapter" urlExample="postgres://user:pass@localhost:5432/myapp" />

      <h2 id="advanced">Advanced: manual wiring</h2>
      <p>
        The older <code>createPostgresDatabaseAdapter(&#123; adminPool &#125;)</code> still works with{" "}
        <code>createTenant(&#123; storage, database &#125;)</code>. Most apps should use{" "}
        <code>createPostgresAdapter</code> instead.
      </p>

      <Theory page="tenant-postgres" />

      <PackagePages pkg="tenant-postgres" />
    </>
  );
}
