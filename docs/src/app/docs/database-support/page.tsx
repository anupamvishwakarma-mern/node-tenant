import Link from "next/link";
import type { Metadata } from "next";
import { About, Theory } from "@/components/About";
import { CodeBlock } from "@/components/CodeBlock";
import { Explain } from "@/components/Explain";
import {
  anyMigration,
  capsMongo,
  capsMysql,
  capsPostgres,
  capsSqlServer,
  dataApi,
  installMongo,
  installMysql,
  installPostgres,
  installSqlServer,
  migrateSchema,
  unsupportedStrategy,
} from "@/content/snippets";

export const metadata: Metadata = {
  title: "Database Support — node-tenant",
  description: "MongoDB, PostgreSQL, MySQL and SQL Server: what each database supports.",
};

const rows: Array<[string, string, string, string, string, string]> = [
  ["MongoDB", "✅", "—", "✅", "external", "Migrations via an external tool (e.g. migrate-mongo)"],
  ["PostgreSQL", "✅", "✅", "✅", "✅", "—"],
  ["MySQL", "✅", "—", "✅", "✅", "Schema = database in MySQL"],
  ["SQL Server", "✅", "✅", "✅", "✅", "—"],
];

const installs: Array<[string, string]> = [
  ["MongoDB", installMongo],
  ["PostgreSQL", installPostgres],
  ["MySQL", installMysql],
  ["SQL Server", installSqlServer],
];

export default function DatabaseSupportPage() {
  return (
    <>
      <h1>Database Support</h1>
      <p>
        node-tenant works with 4 databases. Each database has an <strong>adapter</strong>. An adapter is one line that
        connects node-tenant to your database. Every adapter works the same way.
      </p>

      <About page="database-support" />

      <h2 id="table">What each database supports</h2>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Database</th><th>tenantId</th><th>schema</th><th>database</th><th>Migrations</th><th>Notes</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([db, t, s, d, m, n]) => (
              <tr key={db}>
                <td><strong>{db}</strong></td><td>{t}</td><td>{s}</td><td>{d}</td><td>{m}</td><td>{n}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        Not sure which strategy? See <Link href="/docs/strategy">Which strategy should I choose?</Link>
      </p>

      <h2 id="install">Install</h2>
      {installs.map(([db, cmd]) => (
        <CodeBlock key={db} title={db} code={cmd} />
      ))}
      <Explain>Install the core, the adapter for your database, and the database driver.</Explain>

      <h2 id="capabilities">Check what your database supports</h2>
      <p>Every adapter tells you what it can do. It reads nothing from the database for this.</p>
      <CodeBlock title="mongodb.js" code={capsMongo} />
      <Explain>MongoDB has no schemas. Migrations use an external tool.</Explain>
      <CodeBlock title="postgres.js" code={capsPostgres} />
      <Explain>PostgreSQL supports all three strategies and runs migrations.</Explain>
      <CodeBlock title="mysql.js" code={capsMysql} />
      <Explain>In MySQL a schema is the same as a database, so &quot;schema&quot; is not offered.</Explain>
      <CodeBlock title="sqlserver.js" code={capsSqlServer} />
      <Explain>SQL Server supports all three strategies and runs migrations.</Explain>

      <h2 id="startup-error">Wrong strategy? You find out at startup</h2>
      <CodeBlock title="tenant.js" code={unsupportedStrategy} />
      <Explain>
        The app stops with a clear message before any request. It never fails later, in the middle of a query.
      </Explain>

      <h2 id="data">Your data: tenant.db()</h2>
      <p>
        <code>tenant.db(&apos;name&apos;)</code> reads and writes data for the current tenant. The same code works on
        every database. On SQL databases the table is created for you.
      </p>
      <CodeBlock title="notes.js" code={dataApi} />
      <Explain>Acme saved one note. The count only looked at Acme&apos;s notes.</Explain>
      <p>
        Methods: <code>insert</code>, <code>find</code>, <code>findOne</code>, <code>update</code>, <code>delete</code>,{" "}
        <code>count</code>. Filters match exact values: <code>10</code> and <code>&quot;10&quot;</code> are different.
      </p>

      <h2 id="migrations">Migrations (SQL databases)</h2>
      <p>Put <code>.sql</code> files in a folder. They run in name order, once per tenant.</p>
      <CodeBlock title="migrations/001_create_invoices.sql" code={anyMigration} />
      <CodeBlock title="migrate.js" code={migrateSchema} />
      <Explain>
        Globex got its own schema, and the invoices table was created inside it. A second run skips files that already ran.
      </Explain>
      <p>
        MongoDB has no SQL migrations. Use a tool such as <code>migrate-mongo</code>.
      </p>

      <h2 id="advanced">Advanced: manual wiring</h2>
      <p>
        The older building blocks still work: <code>createMongoStorage</code>, <code>mongooseStorage</code>,{" "}
        <code>createMongoDBDatabaseAdapter</code>, <code>createPostgresDatabaseAdapter</code>,{" "}
        <code>createMySQLDatabaseAdapter</code> and <code>createSQLServerDatabaseAdapter</code>. Pass them to{" "}
        <code>createTenant(&#123; storage, database &#125;)</code>. Most apps should use an adapter instead.
      </p>

      <Theory page="database-support" />
    </>
  );
}
