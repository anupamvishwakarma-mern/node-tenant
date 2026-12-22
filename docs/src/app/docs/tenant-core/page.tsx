import Link from "next/link";
import type { Metadata } from "next";
import { About, Theory } from "@/components/About";
import { PackagePages } from "@/components/PackagePages";
import { CodeBlock } from "@/components/CodeBlock";
import { Explain, TermsBox } from "@/components/Explain";
import { coreContext, coreManager, coreOptions, coreSlug, orgCreate, tenantJs } from "@/content/snippets";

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
  ["tenant.manager", "The full TenantManager (events, plugins, sharing, organizations)."],
  ["tenant.switchTenant(userId, idOrSlug)", "Organization admins only: switch to another website of the company. Needs orgAccess."],
];

const orgTerms: Array<[string, string]> = [
  ["Tenant", "One website or workspace of a customer, e.g. Acme India. Its data is kept apart."],
  ["Organization", "One company that owns one or more tenants, e.g. Acme Group."],
  ["Slug", "A short name made of a-z, 0-9 and _, e.g. acme_group. Each slug is used once."],
  ["orgAdmin", "A person who may manage every tenant of ONE organization. Your app decides who that is."],
];

const orgRules = [
  "A tenant belongs to one organization at most. To move it, detach it first. The library never moves it on its own.",
  "You can't delete an organization that still has tenants. Pass { detachTenants: true } to take them out first. The tenants and their data stay.",
  "A bad slug (Acme Group, acme-group) throws InvalidOrganizationSlugError. A slug that is taken throws OrganizationSlugTakenError.",
  "Users and logins stay in your app. The library never stores them.",
];

const orgHow = [
  "Data model: each tenant record has an optional organizationId. Organizations are stored by your storage adapter (MongoDB, Prisma, SQL or memory), next to the tenants.",
  "Slugs are checked in tenant-core first. A unique index in the database stops two requests that create the same slug at once; both cases throw OrganizationSlugTakenError.",
  "Events: organization.created, organization.tenant.attached and organization.tenant.detached. Listen with tenant.manager.on(...). Attach, detach and delete are written to audit_logs (unless auditEnabled: false).",
  "Admin switching (orgAccess): you give a getRole(userId, organizationId) callback and a secret. A switch returns a signed token. Every request checks it again: same user, still orgAdmin, tenant still in the organization, tenant active. Any error or timeout means access denied. Every switch and every refusal is written to audit_logs, always.",
  "One request works in ONE tenant. There is no API that reads several tenants at once.",
];

const orgMethods: Array<[string, string]> = [
  ["createOrganization({ name, slug })", "Creates an organization. The slug follows the tenant slug rules."],
  ["getOrganization(id) / getOrganizationBySlug(slug)", "Finds one organization, or null."],
  ["attachTenant(tenantId, orgId)", "Puts an existing tenant in an organization."],
  ["detachTenant(tenantId)", "Takes a tenant out. The tenant and its data stay."],
  ["getTenantsForOrg(orgId)", "Lists the tenants of one organization."],
  ["deleteOrganization(id, { detachTenants })", "Deletes it. Refuses while it has tenants, unless detachTenants is true."],
];

export default function Page() {
  return (
    <>
      <h1>@node-tenant/tenant-core</h1>
      <p>The engine. It finds the tenant of each request and keeps it for you.</p>
      <CodeBlock title="terminal" code="npm install @node-tenant/tenant-core" />

      <About page="tenant-core" />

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

      <h2 id="organizations">Organizations: one company, many websites</h2>
      <p>
        Think of a company like Acme Group. It runs two websites: Acme India and Acme USA. In node-tenant each website
        is a <strong>tenant</strong>. Its data stays separate. The company is an <strong>organization</strong>. It
        groups those tenants, so you know they belong together.
      </p>
      <TermsBox terms={orgTerms} />

      <h3 id="org-need">Do you need it?</h3>
      <ul>
        <li>One customer has many websites, shops or branches → yes.</li>
        <li>One person at that customer should manage all of them → yes.</li>
        <li>Every customer has exactly one website → no. Skip this section.</li>
      </ul>

      <h3 id="org-steps">How to add it, in 3 steps</h3>
      <ol>
        <li>
          Create the organization: <code>tenant.manager.createOrganization(&#123; name, slug &#125;)</code>.
        </li>
        <li>
          Put tenants in it: pass <code>organizationId</code> to <code>addTenant()</code>. For a tenant that already
          exists, call <code>tenant.manager.attachTenant()</code>.
        </li>
        <li>
          Optional: let a company admin switch between its websites. Add <code>orgAccess</code> to{" "}
          <code>createTenant()</code>. The <Link href="/docs/organizations#org-admins">Organizations guide</Link> shows how.
        </li>
      </ol>
      <CodeBlock title="org.js" code={orgCreate} />
      <Explain>
        We made one organization, Acme Group. Then we made two tenants and gave each one Acme&apos;s id.{" "}
        <code>getTenantsForOrg()</code> lists the websites of Acme. <code>getOrganizationBySlug()</code> finds Acme
        again by its short name.
      </Explain>

      <h3 id="org-methods">All organization methods</h3>
      <p>
        They live on <code>tenant.manager</code>:
      </p>
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>Method</th><th>What it does</th></tr>
          </thead>
          <tbody>
            {orgMethods.map(([name, what]) => (
              <tr key={name}><td><code>{name}</code></td><td>{what}</td></tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3 id="org-rules">Rules the library keeps for you</h3>
      <ul>
        {orgRules.map((r) => (
          <li key={r}>{r}</li>
        ))}
      </ul>

      <h3 id="org-how">How it works (for experienced developers)</h3>
      <ul>
        {orgHow.map((r) => (
          <li key={r}>{r}</li>
        ))}
      </ul>
      <p>
        Full guide with attach, delete and admin switching in Express:{" "}
        <Link href="/docs/organizations">Organizations: one company, many websites</Link>.
      </p>

      <h2 id="manager">Advanced: TenantManager</h2>
      <p>
        <code>createTenant()</code> builds a <code>TenantManager</code> for you. You can also use it directly.
      </p>
      <CodeBlock title="manager.ts" code={coreManager} />
      <Explain>You listened to the <code>tenant.created</code> event. It fired when Acme was created.</Explain>

      <Theory page="tenant-core" />

      <PackagePages pkg="tenant-core" />
    </>
  );
}
