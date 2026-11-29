import type { Metadata } from "next";
import { CodeBlock } from "@/components/CodeBlock";
import { Explain } from "@/components/Explain";
import { coreContext, coreManager, coreOptions, coreSlug, tenantJs } from "@/content/snippets";

export const metadata: Metadata = { title: "tenant-core — node-tenant" };

const api: Array<[string, string]> = [
  ["tenant.middleware()", "Express middleware. Finds the tenant, answers 401 / 403."],
  ["tenant.addTenant({ name, slug })", "Creates a tenant (status active)."],
  ["tenant.ensureTenant({ name, slug })", "Same, but returns the existing tenant if the slug exists."],
  ["tenant.getTenant(idOrSlug)", "Finds one tenant, or null."],
  ["tenant.listTenants(filter?)", "Lists tenants, e.g. { status: 'active' }."],
  ["tenant.deleteTenant(idOrSlug, { deleteData })", "Deletes a tenant. deleteData: true also deletes its data."],
  ["tenant.runAsTenant(idOrSlug, fn)", "Runs code as a tenant (scripts, cron jobs)."],
  ["tenant.current()", "The current tenant inside a request."],
  ["tenant.manager", "The full TenantManager (events, plugins, sharing)."],
];

export default function Page() {
  return (
    <>
      <h1>@node-tenant/tenant-core</h1>
      <p>The engine. It finds the tenant of each request and keeps it for you.</p>
      <CodeBlock title="terminal" code="npm install @node-tenant/tenant-core" />

      <h2 id="setup">The 3-line setup</h2>
      <CodeBlock title="tenant.js" code={tenantJs} />
      <Explain>
        <code>createTenant()</code> wires everything together. Then <code>app.use(tenant.middleware())</code> finds the
        tenant of each request.
      </Explain>

      <h2 id="api">What tenant gives you</h2>
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>Property</th><th>What it does</th></tr>
          </thead>
          <tbody>
            {api.map(([name, what]) => (
              <tr key={name}><td><code>{name}</code></td><td>{what}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>All options:</p>
      <CodeBlock title="tenant.js" code={coreOptions} />
      <Explain>
        You picked the <code>header</code> resolver. Now the tenant comes from the <code>x-tenant-id</code> header.
      </Explain>

      <h2 id="slugs">Tenant slugs</h2>
      <p>
        A slug is the short name of a tenant, like <code>acme</code>. It becomes part of database names. So the library
        checks it before any database sees it. Rules: only <code>a-z</code>, <code>0-9</code> and <code>_</code>. 1 to
        50 characters.
      </p>
      <CodeBlock title="slug.js" code={coreSlug} />
      <Explain>Dashes, spaces and SQL characters fail. <code>addTenant()</code> throws for them.</Explain>

      <h2 id="context">Tenant context</h2>
      <p>Inside a request, any function can read the current tenant.</p>
      <CodeBlock title="server.js" code={coreContext} />
      <Explain>The middleware stored the tenant for this request. You read it without passing it around.</Explain>

      <h2 id="manager">Advanced: TenantManager</h2>
      <p>
        <code>createTenant()</code> builds a <code>TenantManager</code> for you. You can also use it directly.
      </p>
      <CodeBlock title="manager.ts" code={coreManager} />
      <Explain>You listened to the <code>tenant.created</code> event. It fired when Acme was created.</Explain>
    </>
  );
}
