import Link from "next/link";
import type { Metadata } from "next";
import { About, Theory } from "@/components/About";
import { PackagePages } from "@/components/PackagePages";
import { CodeBlock } from "@/components/CodeBlock";
import { Explain } from "@/components/Explain";
import { VideoWalkthrough } from "@/components/VideoWalkthrough";
import {
  modelsJs,
  mongooseBulkWrite,
  mongooseDatabase,
  mongoosePluginOptions,
  mongoosePluginUse,
  mongooseStrict,
} from "@/content/snippets";

export const metadata: Metadata = { title: "tenant-mongoose — node-tenant" };

const rows: Array<[string, string]> = [
  ["create(), save(), insertMany() (also lean: true)", "Sets tenantId to the current tenant."],
  ["bulkWrite()", "Filters every update, replace and delete by tenant. Stamps inserts. Changing tenantId throws."],
  ["find, findOne, countDocuments, distinct", "Adds { tenantId } to the filter."],
  ["updateOne, updateMany, findOneAndUpdate, replaceOne", "Filters by tenant. Changing tenantId throws."],
  ["deleteOne, deleteMany, findOneAndDelete", "Filters by tenant."],
  ["aggregate()", "Adds { $match: { tenantId } } as the first stage."],
  ["estimatedDocumentCount()", "Throws. Use countDocuments()."],
  ["Any query without a tenant", "Throws."],
];

export default function Page() {
  return (
    <>
      <h1>@node-tenant/tenant-mongoose</h1>
      <p>Mongoose support. It filters your Mongoose queries by tenant. Tested with Mongoose 8 and 9.</p>
      <div className="not-prose my-4 rounded-lg border border-[#087ea4]/40 bg-[#e6f6fc] p-4 text-sm text-gray-800">
        <strong>tenant-mongoose or tenant-mongodb?</strong> Use this package when your app uses Mongoose models. Use tenant-mongodb for the adapter (tenant list, tenant.db(), one database per tenant). Many apps use both. See{" "}
        <Link href="/docs/mongodb-packages" className="font-semibold text-[#087ea4] hover:underline">
          MongoDB: which package?
        </Link>
      </div>
      <CodeBlock title="terminal" code="npm install @node-tenant/tenant-core @node-tenant/tenant-mongoose mongoose" />
      <ul>
        <li>
          <strong><code>tenantIdPlugin</code></strong> — one shared database. Every document gets a{" "}
          <code>tenantId</code>. Start here.
        </li>
        <li>
          <strong><code>useTenantModel</code></strong> — every tenant gets its own database.
        </li>
      </ul>
      <p>
        There is <strong>no</strong> <code>tenantMongoosePlugin</code> export. Old docs showed it by mistake. Use{" "}
        <code>tenantIdPlugin</code> on each schema.
      </p>

      <About page="tenant-mongoose" />

      <h2 id="video">Video walkthrough</h2>
      <p>
        Watch a full tenant-mongoose setup in VS Code, step by step. Available in English and Hindi.
      </p>
      <VideoWalkthrough
        videos={[
          { label: "English", id: "8L-Eb7Fx_2E", title: "tenant-mongoose setup (English)", lang: "en" },
          { label: "हिंदी (Hindi)", id: "JYpsH5uDlxs", title: "tenant-mongoose setup (Hindi)", lang: "hi" },
        ]}
      />

      <h2 id="tenant-id-plugin">tenantIdPlugin — one shared database</h2>
      <CodeBlock title="models.js" code={modelsJs} />
      <Explain>
        Every user gets a <code>tenantId</code>. Every query is filtered by the current tenant.
      </Explain>
      <p>
        Use it as tenant <code>globex</code>. After the quick start, Acme already has a user called Rahul:
      </p>
      <CodeBlock title="use.js" code={mongoosePluginUse} />
      <Explain>
        The plugin saved Globex&apos;s id on Priya. Then <code>find()</code>{" "}returned only Globex&apos;s users, not Rahul.
      </Explain>
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>Operation</th><th>What happens</th></tr>
          </thead>
          <tbody>
            {rows.map(([op, what]) => (
              <tr key={op}><td><code>{op}</code></td><td>{what}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>Outside a request there is no tenant, so queries fail on purpose:</p>
      <CodeBlock title="no-tenant.js" code={mongooseStrict} />
      <Explain>
        The plugin refused to return everyone&apos;s data. In scripts, use <code>tenant.runAsTenant()</code>.
      </Explain>
      <p>Options:</p>
      <CodeBlock title="options.js" code={mongoosePluginOptions} />
      <Explain>
        The plugin added a <code>tenantId</code> field to the schema.
      </Explain>
      <p>
        <code>deleteWithTenant: false</code> keeps a model&apos;s data when its tenant is deleted with{" "}
        <code>{'{ deleteData: true }'}</code>. Use it for invoices.
      </p>
      <p>
        <code>bulkWrite()</code> is filtered too:
      </p>
      <CodeBlock title="bulk.js" code={mongooseBulkWrite} />
      <Explain>
        Globex updated &quot;all&quot; users. Only Globex&apos;s users changed. Rahul in Acme kept his email.
      </Explain>
      <p>
        <strong>Not filtered:</strong> raw <code>Model.collection.*</code> calls (they skip Mongoose), and{" "}
        <code>$lookup</code> into other collections.
      </p>

      <h2 id="database-per-tenant">useTenantModel — one database per tenant</h2>
      <CodeBlock title="server.js" code={mongooseDatabase} />
      <Explain>
        Each request used its own tenant&apos;s database. The slug is checked before it becomes a database name.
      </Explain>

      <Theory page="tenant-mongoose" />

      <PackagePages pkg="tenant-mongoose" />
    </>
  );
}
