import Link from "next/link";
import type { Metadata } from "next";
import { About, Theory } from "@/components/About";
import { CodeBlock } from "@/components/CodeBlock";
import { Explain, TermsBox } from "@/components/Explain";
import {
  installMongoBoth,
  installMongodbOnly,
  installMongooseOnly,
  mongoDatabasePerTenant,
  mongoUseBoth,
} from "@/content/snippets";

export const metadata: Metadata = {
  title: "MongoDB: which package? — node-tenant",
  description: "When to use tenant-mongoose, when to use tenant-mongodb, and how to use both.",
};

const terms: Array<[string, string]> = [
  ["Mongoose model", "A class built from a Mongoose schema, e.g. User.find(). Has validation, hooks and populate."],
  ["Native driver", "The official mongodb package. You work with collections directly, no schemas."],
  ["Adapter", "One line that connects node-tenant to your database: createMongoAdapter()."],
  ["tenant.db()", "node-tenant's own small data API. The same code works on every database."],
];

const quick: Array<[string, string, string]> = [
  ["I already use Mongoose models (schemas, validation, populate).", "tenant-mongoose", "tenantIdPlugin on each schema"],
  ["I don't use Mongoose. I want simple code that also works on PostgreSQL, MySQL or SQL Server later.", "tenant-mongodb", "createMongoAdapter() + tenant.db()"],
  ["I want one database per tenant, created and dropped for me.", "tenant-mongodb", "createMongoAdapter() with strategy 'database'"],
  ["One database per tenant AND Mongoose models.", "both", "createMongoAdapter() + useTenantModel()"],
  ["I want the native driver (Db, aggregation) for one tenant.", "tenant-mongodb", "adapter.switchTo(tenant) returns a Db"],
];

const packages: Array<[string, string, string]> = [
  [
    "tenant-mongoose",
    "Filters your Mongoose models by tenant.",
    "tenantIdPlugin (one shared database) · useTenantModel + createConnectionPool (one database per tenant)",
  ],
  [
    "tenant-mongodb",
    "The MongoDB adapter: tenant list, tenant.db(), strategies, creating and dropping tenant databases.",
    "createMongoAdapter() · advanced: createMongoDBDatabaseAdapter()",
  ],
  [
    "tenant-storage-mongodb",
    "Only the list of tenants. Already inside createMongoAdapter(), so you need it alone only without an adapter.",
    "mongooseStorage() · createMongoStorage()",
  ],
];

export default function MongodbPackagesPage() {
  return (
    <>
      <h1>MongoDB: which package?</h1>
      <p>
        node-tenant has two MongoDB packages. <strong>tenant-mongoose</strong> is for Mongoose models.{" "}
        <strong>tenant-mongodb</strong> is the database adapter. Many apps use both.
      </p>
      <TermsBox terms={terms} />

      <About page="mongodb-packages" />

      <h2 id="quick-answer">Quick answer</h2>
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>Your situation</th><th>Use</th><th>How</th></tr>
          </thead>
          <tbody>
            {quick.map(([situation, use, how]) => (
              <tr key={situation}>
                <td>{situation}</td>
                <td><strong>{use}</strong></td>
                <td><code>{how}</code></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        <strong>Not sure? Starting a new app with Mongoose? Use tenant-mongoose</strong>, like the{" "}
        <Link href="/docs/quick-start">5-Minute Quick Start</Link>. Add tenant-mongodb when you need one database per
        tenant.
      </p>

      <h2 id="what-each-does">What each package does</h2>
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>Package</th><th>Job</th><th>Main exports</th></tr>
          </thead>
          <tbody>
            {packages.map(([name, job, exports]) => (
              <tr key={name}>
                <td><Link href={`/docs/${name}`}><code>{name}</code></Link></td>
                <td>{job}</td>
                <td>{exports}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 id="install">Install</h2>
      <CodeBlock title="Mongoose only (the quick start)" code={installMongooseOnly} />
      <CodeBlock title="No Mongoose (tenant.db())" code={installMongodbOnly} />
      <CodeBlock title="Both" code={installMongoBoth} />
      <Explain>Pick one line. Each installs everything that path needs.</Explain>

      <h2 id="both">Use both: Mongoose models + the adapter</h2>
      <p>
        tenant-mongodb gives you the tenant list and <code>tenant.db()</code>. tenant-mongoose filters your Mongoose
        models. They share the same tenant, so they work side by side.
      </p>
      <CodeBlock title="app.js" code={mongoUseBoth} />
      <Explain>
        Acme saved one user through a Mongoose model and one note through <code>tenant.db()</code>. Both were saved for
        Acme only.
      </Explain>

      <h2 id="database-per-tenant">One database per tenant, with Mongoose</h2>
      <p>
        tenant-mongodb creates and drops each tenant&apos;s database. tenant-mongoose opens Mongoose models on it.{" "}
        <strong>Use the same prefix in both</strong>, so they point to the same database.
      </p>
      <CodeBlock title="app.js" code={mongoDatabasePerTenant} />
      <Explain>
        Creating Globex made the database <code>myapp_globex</code>. The Mongoose model saved Priya there. Deleting
        Globex dropped that database.
      </Explain>

      <h2 id="switching">Might you move to PostgreSQL later?</h2>
      <p>
        Mongoose models only work on MongoDB. If you might switch databases later, keep your data code on{" "}
        <code>tenant.db()</code>. Then only <code>tenant.js</code> changes. See{" "}
        <Link href="/docs/switching-databases">Switching Databases</Link>.
      </p>

      <Theory page="mongodb-packages" />
    </>
  );
}
