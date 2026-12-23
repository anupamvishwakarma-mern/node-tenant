import type { Metadata } from "next";
import { About, Theory } from "@/components/About";
import { PackagePages } from "@/components/PackagePages";
import { CodeBlock } from "@/components/CodeBlock";
import { Explain } from "@/components/Explain";
import { storageIndex, storageNative, tenantJs } from "@/content/snippets";

export const metadata: Metadata = { title: "tenant-storage-mongodb — node-tenant" };

export default function Page() {
  return (
    <>
      <h1>@node-tenant/tenant-storage-mongodb</h1>
      <p>
        Saves your <strong>list of tenants</strong> in MongoDB. Your app data (users, orders) is not stored here.
        tenant-mongoose handles that.
      </p>
      <CodeBlock title="terminal" code="npm install @node-tenant/tenant-core @node-tenant/tenant-storage-mongodb" />

      <About page="tenant-storage-mongodb" />

      <h2 id="mongoose">mongooseStorage() — with Mongoose</h2>
      <CodeBlock title="tenant.js" code={tenantJs} />
      <Explain>
        <code>mongooseStorage()</code> uses the connection from <code>mongoose.connect()</code>. Tenants go into the{" "}
        <code>tenants</code> collection.
      </Explain>
      <p>
        It works even if <code>mongoose.connect()</code> has not finished yet. It waits on first use. To use another
        connection, pass it: <code>mongooseStorage(myConnection)</code>.
      </p>

      <h2 id="native">createMongoStorage(db) — with the native driver</h2>
      <CodeBlock title="app.js" code={storageNative} />
      <Explain>
        Acme was saved in the <code>tenants</code> collection of <code>tenant_control</code>.
      </Explain>

      <h2 id="index">Duplicate protection (automatic)</h2>
      <p>
        On first use, the adapter creates its indexes. Unique indexes on <code>tenants.slug</code> and{" "}
        <code>tenant_domains.domain</code> stop two requests from creating the same tenant at once.
      </p>
      <CodeBlock title="race.js" code={storageIndex} />
      <Explain>Both requests arrived together. MongoDB saved only one Wayne and rejected the other.</Explain>
      <p>
        If the indexes can&apos;t be built, the app keeps working and Node prints a warning. This happens when old data
        already has duplicate slugs. Fix the data, then run <code>await storage.ensureIndexes()</code> to see the exact
        error. To manage indexes yourself, pass <code>{'{ autoIndex: false }'}</code>.
      </p>

      <Theory page="tenant-storage-mongodb" />

      <PackagePages pkg="tenant-storage-mongodb" />
    </>
  );
}
