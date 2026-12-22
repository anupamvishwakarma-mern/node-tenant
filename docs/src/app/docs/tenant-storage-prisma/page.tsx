import Link from "next/link";
import type { Metadata } from "next";
import { About, Theory } from "@/components/About";
import { PackagePages } from "@/components/PackagePages";
import { CodeBlock } from "@/components/CodeBlock";
import { Explain } from "@/components/Explain";
import {
  prismaTenantJs,
  storageAdd,
  storageDelete,
  storageDuplicate,
  storageInstall,
  storagePush,
} from "@/content/snippets";

export const metadata: Metadata = { title: "tenant-storage-prisma — node-tenant" };

const tables: Array<[string, string, string]> = [
  ["Tenant", "tenants", "One row per tenant: name, slug, status."],
  ["TenantDomain", "tenant_domains", "Custom domains, e.g. acme.com → Acme."],
  ["AuditLog", "audit_logs", "What happened to a tenant, e.g. \"tenant.created\"."],
  ["TenantOrganization", "tenant_organizations", "Groups of tenants."],
  ["TenantRelationship", "tenant_relationships", "Links between two tenants."],
  ["ResourceShare", "resource_shares", "Data one tenant shares with another."],
];

export default function TenantStoragePrismaPage() {
  return (
    <>
      <h1>@node-tenant/tenant-storage-prisma</h1>
      <p>
        Saves the list of tenants in your SQL database, through Prisma. Use it together with{" "}
        <Link href="/docs/tenant-prisma">tenant-prisma</Link>.
      </p>

      <About page="tenant-storage-prisma" />

      <h2 id="what-it-does">What it does</h2>
      <p>
        Your app needs a list of its tenants (customers). This package saves that list in your own database, with your
        own Prisma client. It does not filter your app data. <code>tenant-prisma</code> does that.
      </p>
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>Term</th><th>Meaning (one line)</th></tr>
          </thead>
          <tbody>
            <tr><td><strong>Tenant</strong></td><td>One customer of your app, e.g. &quot;Acme Corp&quot;.</td></tr>
            <tr><td><strong>Storage adapter</strong></td><td>The place where the list of tenants is saved.</td></tr>
            <tr>
              <td><strong>Tenant tables</strong></td>
              <td>The tables this package uses: <code>tenants</code>, <code>tenant_domains</code>, and a few more.</td>
            </tr>
          </tbody>
        </table>
      </div>

      <h2 id="setup">Setup in 4 steps</h2>

      <h3>1. Install</h3>
      <CodeBlock title="terminal" code={storageInstall} />
      <Explain>
        <code>tenant-core</code> runs the tenant logic. This package saves the tenants. <code>prisma</code> is the
        Prisma command line tool.
      </Explain>

      <h3>2. Copy the tenant tables</h3>
      <p>
        Open <code>node_modules/@node-tenant/tenant-storage-prisma/schema.prisma</code>. Copy its models into your{" "}
        <code>prisma/schema.prisma</code>:
      </p>
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>Model</th><th>Table</th><th>What it stores</th></tr>
          </thead>
          <tbody>
            {tables.map(([model, table, what]) => (
              <tr key={model}>
                <td><code>{model}</code></td>
                <td><code>{table}</code></td>
                <td>{what}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Explain>Your schema now has your own tables and the tenant tables, side by side.</Explain>

      <h3>3. Create the tables</h3>
      <CodeBlock title="terminal" code={storagePush} />
      <Explain>Prisma created the tenant tables in your database.</Explain>

      <h3>4. Connect it in tenant.js</h3>
      <CodeBlock title="tenant.js" code={prismaTenantJs} />
      <Explain>
        <code>createPrismaStorage(prisma)</code> saves tenants with your own Prisma client. <code>db.js</code> is shown
        on the <Link href="/docs/tenant-prisma#setup">tenant-prisma page</Link>.
      </Explain>

      <h2 id="add">Add and read a tenant</h2>
      <CodeBlock title="add-tenant.js" code={storageAdd} />
      <Explain>
        Acme was saved in the <code>tenants</code> table. <code>getTenant</code> found it by its slug.
      </Explain>
      <p>A slug can be used only once:</p>
      <CodeBlock title="duplicate.js" code={storageDuplicate} />
      <Explain>
        The database refused a second &quot;acme&quot;. This also holds when two requests arrive at the same time.
      </Explain>

      <h2 id="delete">Delete a tenant</h2>
      <CodeBlock title="delete-tenant.js" code={storageDelete} />
      <Explain>
        The tenant row is gone. Its domains, relationships and shares were deleted with it. Its audit logs stay, so you
        keep the history.
      </Explain>
      <p>
        To delete the tenant&apos;s app data too, use <code>{"{ deleteData: true }"}</code> with tenant-prisma. See{" "}
        <Link href="/docs/tenant-prisma">tenant-prisma</Link>.
      </p>

      <h2 id="prisma-7">Prisma 5, 6 and 7</h2>
      <p>
        This package works on Prisma 5, 6 and 7. On Prisma 7, your <code>db.js</code> and{" "}
        <code>prisma.config.ts</code> change. See{" "}
        <Link href="/docs/tenant-prisma#prisma-versions">Prisma 5, 6 and 7</Link>. <code>tenant.js</code> stays the
        same.
      </p>

      <h2 id="api">API</h2>
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>Function</th><th>What it does</th></tr>
          </thead>
          <tbody>
            <tr>
              <td><code>createPrismaStorage(prisma)</code></td>
              <td>
                Returns a storage adapter for <code>{"createTenant({ storage })"}</code>. <code>prisma</code> is your{" "}
                <code>PrismaClient</code>.
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p>Errors you may see:</p>
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>Message</th><th>Why</th></tr>
          </thead>
          <tbody>
            <tr>
              <td><code>Tenant slug &quot;x&quot; already exists</code></td>
              <td>Another tenant has this slug.</td>
            </tr>
            <tr>
              <td><code>Domain &quot;x&quot; already exists</code></td>
              <td>Another tenant has this domain.</td>
            </tr>
          </tbody>
        </table>
      </div>

      <Theory page="tenant-storage-prisma" />

      <PackagePages pkg="tenant-storage-prisma" />

      <h2 id="status">Status</h2>
      <p>Released from version 0.2.0. Tested on PostgreSQL 16 with Prisma 5, 6 and 7.</p>

      <h2 id="license">License</h2>
      <p>MIT © Anupam Vishwakarma. Free to use in personal and commercial projects.</p>
    </>
  );
}
