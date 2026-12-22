import Link from "next/link";
import type { Metadata } from "next";
import { About, Theory } from "@/components/About";
import { PackagePages } from "@/components/PackagePages";
import { CodeBlock } from "@/components/CodeBlock";
import { Explain } from "@/components/Explain";
import { expressManual } from "@/content/snippets";

export const metadata: Metadata = { title: "tenant-express — node-tenant" };

export default function Page() {
  return (
    <>
      <h1>@node-tenant/tenant-express</h1>
      <p>Extra Express helpers.</p>
      <p>
        <strong>Most apps don&apos;t need this package.</strong> <code>app.use(tenant.middleware())</code> from
        tenant-core already works with Express 4 and 5. See the <Link href="/docs/quick-start">Quick Start</Link>.
      </p>
      <p>
        Use this package for <code>getCurrentTenant()</code>, or when you build the <code>TenantManager</code> yourself.
      </p>
      <CodeBlock title="terminal" code="npm install @node-tenant/tenant-core @node-tenant/tenant-express express" />

      <About page="tenant-express" />

      <h2 id="usage">Usage</h2>
      <CodeBlock title="server.js" code={expressManual} />
      <Explain>
        <code>tenantMiddleware()</code> found the tenant. <code>getCurrentTenant()</code> read it inside the route.
      </Explain>

      <h2 id="how">What the middleware does</h2>
      <ol>
        <li>It finds the tenant with the resolver, for example from the subdomain.</li>
        <li>
          No tenant → <strong>401</strong> <code>{'{"error":"Tenant not found"}'}</code>.
        </li>
        <li>
          Tenant <code>suspended</code> or <code>inactive</code> → <strong>403</strong>.
        </li>
        <li>Otherwise, the rest of the request runs as that tenant.</li>
      </ol>

      <h2 id="options">Options</h2>
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>Option</th><th>Default</th><th>Meaning</th></tr>
          </thead>
          <tbody>
            <tr><td><code>manager</code></td><td>—</td><td>Required. Use <code>tenant.manager</code>.</td></tr>
            <tr><td><code>resolver</code></td><td>—</td><td>Required. Use <code>tenant.resolver</code>.</td></tr>
            <tr><td><code>required</code></td><td><code>true</code></td><td><code>false</code> = requests without a tenant continue.</td></tr>
            <tr><td><code>onNotFound</code></td><td>401 JSON</td><td>Your own response when no tenant is found.</td></tr>
          </tbody>
        </table>
      </div>

      <Theory page="tenant-express" />

      <PackagePages pkg="tenant-express" />
    </>
  );
}
