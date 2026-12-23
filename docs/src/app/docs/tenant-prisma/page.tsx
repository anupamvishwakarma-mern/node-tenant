import Link from "next/link";
import type { Metadata } from "next";
import { About, Theory } from "@/components/About";
import { PackagePages } from "@/components/PackagePages";
import { CodeBlock } from "@/components/CodeBlock";
import { Explain } from "@/components/Explain";
import {
  prisma7Config,
  prisma7Datasource,
  prisma7DbJs,
  prisma7Install,
  prisma7Run,
  prismaBadgeModel,
  prismaById,
  prismaDbJs,
  prismaDelete,
  prismaDeleteBlocked,
  prismaInstall,
  prismaRefuse,
  prismaRun,
  prismaScoped,
  prismaTenantJs,
  prismaTree,
  prismaUserModel,
} from "@/content/snippets";

export const metadata: Metadata = { title: "tenant-prisma — node-tenant" };

const rows: Array<[string, string]> = [
  ["findMany, findFirst, findUnique (+ OrThrow), count, aggregate, groupBy", "Adds the current tenant to where. Filtering by another tenant's id throws."],
  ["create, createMany, createManyAndReturn", "Sets tenantId. Another tenant's id throws."],
  ["update, updateMany, updateManyAndReturn, upsert, delete, deleteMany", "Only the current tenant's rows. Changing tenantId throws."],
  ["Nested create / connect / connectOrCreate", "Children get the tenant. Connecting another tenant's row throws."],
  ["Foreign keys (authorId: '…')", "An id of another tenant's row throws."],
  ["include / select of a relation", "Only the current tenant's rows. Another tenant's row is null."],
  ["Interactive db.$transaction(async (tx) => …)", "tx is filtered too."],
  ["Any query without a tenant", "Throws."],
  ["Tables without tenantId, and the tenant list tables", "Their own rows are never filtered. Related tenant rows are."],
];

export default function TenantPrismaPage() {
  return (
    <>
      <h1>@node-tenant/tenant-prisma</h1>
      <p>
        Prisma support. It filters your Prisma queries by tenant. A tenant never sees another tenant&apos;s rows.
      </p>
      <p>
        Two packages work together: <code>tenant-prisma</code> filters your queries, and{" "}
        <code>tenant-storage-prisma</code> saves the list of tenants. Not using Prisma? See{" "}
        <Link href="/docs/database-support">Database support</Link>.
      </p>

      <About page="tenant-prisma" />

      <h2 id="setup">Setup (Express + Prisma + PostgreSQL)</h2>
      <p>
        This setup is for Prisma 5 and 6. On Prisma 7, three files change: see{" "}
        <a href="#prisma-versions">Prisma 5, 6 and 7</a>.
      </p>
      <CodeBlock code={prismaTree} />
      <p>Install the packages:</p>
      <CodeBlock title="terminal" code={prismaInstall} />
      <Explain>
        <code>tenant-prisma</code> filters your queries. <code>tenant-storage-prisma</code> saves the list of tenants.
      </Explain>
      <p>
        Copy the tenant tables into <code>prisma/schema.prisma</code>. They are in{" "}
        <code>node_modules/@node-tenant/tenant-storage-prisma/schema.prisma</code> (models{" "}
        <code>TenantOrganization</code> to <code>AuditLog</code>).
      </p>
      <p>Every tenant table needs a <code>tenantId</code> column:</p>
      <CodeBlock title="prisma/schema.prisma" code={prismaUserModel} />
      <Explain><code>tenantId</code> says which tenant owns each user. You never fill it yourself.</Explain>
      <CodeBlock title="db.js" code={prismaDbJs} />
      <Explain>
        <code>db</code> is a scoped client. Use <code>db</code> for app data. <code>prisma</code> stays unfiltered for
        the tenant list.
      </Explain>
      <CodeBlock title="tenant.js" code={prismaTenantJs} />
      <Explain>
        Tenants are saved in the <code>tenants</code> table. The tenant tables come from tenant-storage-prisma.
      </Explain>
      <p>
        Create the tables and start the app (<code>DATABASE_URL</code> in <code>.env</code>):
      </p>
      <CodeBlock title="terminal" code={prismaRun} />
      <Explain>
        Prisma created every table of <code>schema.prisma</code>. The app now answers on port 3000.
      </Explain>

      <h2 id="prisma-versions">Prisma 5, 6 and 7</h2>
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>Prisma</th><th>Status</th><th>What changes</th></tr>
          </thead>
          <tbody>
            <tr><td>5.x, 6.x</td><td>Tested (5.22, 6.19)</td><td>Nothing. Use the setup above.</td></tr>
            <tr>
              <td>7.x</td><td>Tested (7.10)</td>
              <td>3 files: <code>schema.prisma</code>, <code>prisma.config.ts</code>, <code>db.js</code>.</td>
            </tr>
            <tr><td>8</td><td>Not supported yet</td><td>npm shows a peer dependency warning.</td></tr>
          </tbody>
        </table>
      </div>
      <p>
        Prisma 7 moved the database URL out of <code>schema.prisma</code>. A client also needs a{" "}
        <strong>driver adapter</strong> (the package that talks to the database). <code>tenant.js</code> and{" "}
        <code>server.js</code> stay the same.
      </p>
      <p>Install the PostgreSQL driver adapter and <code>dotenv</code>:</p>
      <CodeBlock title="terminal" code={prisma7Install} />
      <p>
        In <code>prisma/schema.prisma</code>, remove the <code>url</code> line:
      </p>
      <CodeBlock title="prisma/schema.prisma" code={prisma7Datasource} />
      <p>
        Add <code>prisma.config.ts</code> next to <code>package.json</code>:
      </p>
      <CodeBlock title="prisma.config.ts" code={prisma7Config} />
      <Explain>
        The Prisma CLI (<code>db push</code>, <code>generate</code>) reads the URL from this file.
      </Explain>
      <CodeBlock title="db.js" code={prisma7DbJs} />
      <Explain>
        The only change is the <code>adapter</code>. <code>db</code> filters every query, same as on Prisma 5 and 6.
      </Explain>
      <CodeBlock title="terminal" code={prisma7Run} />
      <Explain>
        Node loads <code>DATABASE_URL</code> from <code>.env</code>. Prisma 7 no longer does it for you.
      </Explain>

      <h2 id="use">Using db</h2>
      <CodeBlock title="users.js" code={prismaScoped} />
      <Explain>Rahul got Acme&apos;s tenantId. Globex asked for users and got none.</Explain>
      <p>Writing another tenant&apos;s id is refused:</p>
      <CodeBlock title="refuse.js" code={prismaRefuse} />
      <Explain>Acme tried to save a user for Globex. The scoped client stopped it.</Explain>
      <p>Reading by id is filtered too:</p>
      <CodeBlock title="by-id.js" code={prismaById} />
      <Explain>Globex knew Rahul&apos;s id. It still got <code>null</code>.</Explain>
      <p>Delete a tenant together with its data:</p>
      <CodeBlock title="delete.js" code={prismaDelete} />
      <Explain>
        Rahul was deleted, then the Acme tenant. Child tables go before parent tables (on Prisma 5, 6 and 7).
      </Explain>
      <p>
        A <strong>global table</strong> (no <code>tenantId</code>) can point to a tenant&apos;s row. Then that row
        can&apos;t be deleted. Example, a <code>Badge</code> table:
      </p>
      <CodeBlock title="prisma/schema.prisma" code={prismaBadgeModel} />
      <CodeBlock title="delete-blocked.js" code={prismaDeleteBlocked} />
      <Explain>
        The badge still pointed to Priya, so Prisma refused (<code>P2003</code> = foreign key error). The Globex tenant
        was kept. Delete the badge, then call <code>deleteTenant</code> again.
      </Explain>

      <h2 id="filtered">What is filtered</h2>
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
      <p>
        <strong>Not filtered:</strong> raw SQL (<code>$queryRaw</code>, <code>$executeRaw</code>) and the plain{" "}
        <code>prisma</code> client.
      </p>

      <Theory page="tenant-prisma" />

      <PackagePages pkg="tenant-prisma" />

      <h2 id="status">Status</h2>
      <ul>
        <li>The examples on this page run on a real Prisma client in the test suite.</li>
        <li>
          The schema and database strategies are tested on PostgreSQL 16 (Prisma 5, 6 and 7). On Prisma 7 with the
          schema strategy, set <code>search_path</code>{" "}on the connection so raw SQL uses the tenant&apos;s schema (see the
          package README).
        </li>
        <li>The full app is in <code>examples/express-prisma-postgres</code>.</li>
      </ul>

      <h2 id="license">License</h2>
      <p>MIT © Anupam Vishwakarma. Free to use in personal and commercial projects.</p>
    </>
  );
}
