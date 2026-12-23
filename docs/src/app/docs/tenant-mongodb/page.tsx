import Link from "next/link";
import type { Metadata } from "next";
import { About, Theory } from "@/components/About";
import { PackagePages } from "@/components/PackagePages";
import { CodeBlock } from "@/components/CodeBlock";
import { Explain } from "@/components/Explain";
import { VideoWalkthrough } from "@/components/VideoWalkthrough";
import { mongodbAdapter } from "@/content/snippets";

export const metadata: Metadata = { title: "tenant-mongodb — node-tenant" };

export default function Page() {
  return (
    <>
      <h1>@node-tenant/tenant-mongodb</h1>
      <p>
        The MongoDB adapter: <code>createMongoAdapter()</code>. It keeps the tenant list, gives you{" "}
        <code>tenant.db()</code>, and works with one shared database (<code>tenantId</code>) or one database per
        tenant (<code>database</code>). Below: the manual, native-driver way.
      </p>
      <CodeBlock
        title="terminal"
        code="npm install @node-tenant/tenant-core @node-tenant/tenant-storage-mongodb @node-tenant/tenant-mongodb mongodb"
      />
      <div className="not-prose my-4 rounded-lg border border-[#087ea4]/40 bg-[#e6f6fc] p-4 text-sm text-gray-800">
        <strong>tenant-mongoose or tenant-mongodb?</strong> Using Mongoose models? You need tenant-mongoose for them. The Quick Start uses tenant-mongoose only. Add this package for the adapter or one database per tenant. See{" "}
        <Link href="/docs/mongodb-packages" className="font-semibold text-[#087ea4] hover:underline">
          MongoDB: which package?
        </Link>
      </div>

      <About page="tenant-mongodb" />

      <h2 id="video">Video walkthrough</h2>
      <p>
        Watch a full setup in VS Code: install, <code>tenant.js</code>, Express routes, a curl test that proves each
        tenant only sees its own data, and switching to one database per tenant. Available in English and Hindi.
      </p>
      <VideoWalkthrough
        videos={[
          { label: "English", id: "GdXeoCayCXE", title: "tenant-mongodb setup (English)", lang: "en" },
          { label: "हिंदी (Hindi)", id: "tPLlfbY_wYE", title: "tenant-mongodb setup (Hindi)", lang: "hi" },
        ]}
      />

      <h2 id="usage">Usage</h2>
      <CodeBlock title="app.js" code={mongodbAdapter} />
      <Explain>
        Creating Acme prepared its own database. <code>switchTenant()</code> returned that database.
      </Explain>

      <h2 id="api">API</h2>
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>Method</th><th>What it does</th></tr>
          </thead>
          <tbody>
            <tr><td><code>createTenantDatabase(tenant)</code></td><td>Prepares <code>tenant_&lt;slug&gt;</code>. Runs when a <code>database</code> tenant is created.</td></tr>
            <tr><td><code>deleteTenantDatabase(tenant)</code></td><td>Drops the database. Runs when the tenant is deleted.</td></tr>
            <tr><td><code>switchTenant(tenant)</code></td><td>Returns the tenant&apos;s <code>Db</code>.</td></tr>
            <tr><td><code>seedTenant(tenant, seedFn)</code></td><td>Calls <code>seedFn(db)</code> with the tenant&apos;s <code>Db</code>.</td></tr>
            <tr><td><code>migrateTenant()</code> / <code>migrateAll()</code></td><td>Do nothing. Use a tool such as <code>migrate-mongo</code>.</td></tr>
          </tbody>
        </table>
      </div>

      <Theory page="tenant-mongodb" />

      <PackagePages pkg="tenant-mongodb" />
    </>
  );
}
