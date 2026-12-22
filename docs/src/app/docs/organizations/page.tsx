import Link from "next/link";
import type { Metadata } from "next";
import { About, Theory } from "@/components/About";
import { CodeBlock } from "@/components/CodeBlock";
import { Explain, TermsBox } from "@/components/Explain";
import { orgAdminJs, orgAttach, orgCreate, orgDelete, orgSwitch, orgSwitchDenied } from "@/content/snippets";

export const metadata: Metadata = {
  title: "Organizations: one company, many websites — node-tenant",
  description:
    "Group tenants under one organization, and let an organization admin switch between them safely.",
};

const terms: Array<[string, string]> = [
  ["Organization", "One company. It owns one or more tenants, e.g. Acme Group."],
  ["Tenant", "One customer website or workspace, e.g. Acme India. Its data stays separate."],
  ["orgAdmin", "A person who may manage every tenant of ONE organization. Your app decides who that is."],
  ["Switch", "Choosing which ONE tenant an orgAdmin works in right now."],
  ["Switch token", "A signed string that remembers the switch. The library checks it on every request."],
  ["Audit log", "A record of who did what. Every switch and every refused attempt is saved."],
];

const needIt = [
  "One customer runs many websites, shops or branches, and you want them grouped.",
  "One person at that company should manage all of those websites.",
  "You want to list or report on all websites of one company.",
];

const steps: Array<[string, string]> = [
  ["Create the organization.", "tenant.manager.createOrganization({ name, slug })"],
  ["Put tenants in it.", "addTenant({ ..., organizationId }) or tenant.manager.attachTenant()"],
  ["Optional: let a company admin switch between its websites.", "createTenant({ orgAccess }) + tenant.switchTenant()"],
];

const rules = [
  "The library never stores users and never handles login. Your app gives it the user id.",
  "Every request is checked again: same user, still orgAdmin, tenant still in the organization, tenant active.",
  "An admin works in ONE tenant at a time. A switch starts a fresh context. Old data does not carry over.",
  "Headers such as x-tenant-id or x-organization-id are deleted on admin routes. Only the signed token counts.",
  "If your role check throws or takes longer than 3 seconds, access is denied.",
  "Detaching a tenant or deleting the organization ends access on the next request.",
];

export default function OrganizationsPage() {
  return (
    <>
      <h1>Organizations: one company, many websites</h1>
      <p>
        Some customers run more than one website. Example: Acme Group runs Acme India and Acme USA. An{" "}
        <strong>organization</strong> groups those tenants. One Acme admin can then switch between them.
      </p>
      <TermsBox terms={terms} />

      <About page="organizations" />

      <h2 id="in-short">In short</h2>
      <p>
        <strong>Do you need it?</strong> Use organizations if:
      </p>
      <ul>
        {needIt.map((n) => (
          <li key={n}>{n}</li>
        ))}
      </ul>
      <p>
        Every customer has one website? Then you don&apos;t need organizations. Skip this page.
      </p>
      <p>
        <strong>How to add it, in 3 steps:</strong>
      </p>
      <ol>
        {steps.map(([what, how]) => (
          <li key={what}>
            {what} <code>{how}</code>
          </li>
        ))}
      </ol>
      <p>
        Steps 1 and 2 need no extra setup. Step 3 needs two things from your app: who is logged in, and who is an admin
        of which company. The library never stores users.
      </p>

      <h2 id="create">Create an organization with two tenants</h2>
      <CodeBlock title="org.js" code={orgCreate} />
      <Explain>
        We created one organization and gave both tenants its <code>organizationId</code>.{" "}
        <code>getTenantsForOrg()</code> lists them. <code>getOrganizationBySlug()</code> finds the organization again.
      </Explain>
      <p>
        An organization slug follows the tenant slug rules: lowercase letters, digits and underscore, like{" "}
        <code>acme_group</code>. Each slug can be used once. A second <code>acme_group</code> throws{" "}
        <code>OrganizationSlugTakenError</code>.
      </p>

      <h2 id="attach">Add or remove a tenant later</h2>
      <CodeBlock title="attach.js" code={orgAttach} />
      <Explain>
        <code>attachTenant()</code> puts an existing tenant in an organization. <code>detachTenant()</code> takes it
        out. The tenant and its data stay.
      </Explain>
      <p>
        A tenant belongs to one organization at most. To move it, detach it first. Then attach it to the new one. The
        library never moves a tenant to another company on its own.
      </p>

      <h2 id="delete">Delete an organization</h2>
      <CodeBlock title="delete.js" code={orgDelete} />
      <Explain>
        The first delete was refused, because Kite Web still belonged to the organization.{" "}
        <code>{"{ detachTenants: true }"}</code> removed the link first. Kite Web still exists.
      </Explain>

      <h2 id="org-admins">Organization admins: switch between tenants</h2>
      <p>
        Add <code>orgAccess</code> to <code>createTenant()</code>. You give it two things. First,{" "}
        <code>getRole(userId, organizationId)</code>: your own check, from your own users. Second, a{" "}
        <code>secret</code> of at least 32 characters, to sign switch tokens. Read it from an environment variable.
      </p>
      <CodeBlock title="switch.js" code={orgSwitch} />
      <Explain>
        Rahul is an orgAdmin of Nova Group, so he sees both Nova websites. <code>switchTenant()</code> gave him a token
        for Nova India. The same token is useless for Priya.
      </Explain>

      <h2 id="denied">What happens when access is refused?</h2>
      <CodeBlock title="denied.js" code={orgSwitchDenied} />
      <Explain>
        Rahul is not an admin of Rival Inc, so the switch threw <code>OrgAccessDeniedError</code>. The refused attempt
        is in <code>audit_logs</code>, with the user, organization, tenants, result and IP address.
      </Explain>

      <h2 id="express">Admin routes in Express</h2>
      <CodeBlock title="org-admin.js" code={orgAdminJs} />
      <Explain>
        <code>/switch/:tenantId</code> stores the signed token in an httpOnly cookie. After that,{" "}
        <code>orgAdminMiddleware()</code> checks every request and runs it inside that ONE tenant. So{" "}
        <code>tenant.db(&apos;orders&apos;)</code>{" "}only returns that tenant&apos;s orders.
      </Explain>
      <p>
        Mount it with your own login middleware:{" "}
        <code>{"app.use('/admin', orgAdminRoutes(tenant, yourLogin))"}</code>. Your login must set{" "}
        <code>req.user.id</code>.
      </p>

      <h2 id="rules">The safety rules</h2>
      <ul>
        {rules.map((r) => (
          <li key={r}>{r}</li>
        ))}
      </ul>
      <p>
        Cache data per tenant with <code>tenantCacheKey(&apos;stats&apos;)</code> from tenant-core. It adds the
        current tenant to the key, so cached data never crosses tenants after a switch.
      </p>

      <h2 id="not-included">Not included (yet)</h2>
      <p>
        There is no built-in members table, no invites and no dashboard that mixes data from many tenants. Keep your
        users and roles in your own app, and answer <code>getRole()</code> from there. See the{" "}
        <Link href="/docs/roadmap">roadmap</Link>.
      </p>

      <Theory page="organizations" />
    </>
  );
}
