import Link from "next/link";
import type { Metadata } from "next";
import { CodeBlock } from "@/components/CodeBlock";
import { ComingSoonBadge } from "@/components/ComingSoon";
import { Explain } from "@/components/Explain";
import {
  prismaById,
  prismaDbJs,
  prismaDelete,
  prismaRefuse,
  prismaScoped,
  prismaTenantJs,
  prismaUserModel,
} from "@/content/snippets";

export const metadata: Metadata = { title: "tenant-prisma (preview) — node-tenant" };

const rows: Array<[string, string]> = [
  ["findMany, findFirst, findUnique (+ OrThrow), count, aggregate, groupBy", "Adds the current tenant to where. The current tenant always wins."],
  ["create, createMany, createManyAndReturn", "Sets tenantId. Another tenant's id throws."],
  ["update, updateMany, upsert, delete, deleteMany", "Only the current tenant's rows. Changing tenantId throws."],
  ["Nested create / connect / connectOrCreate", "Children get the tenant. Connecting another tenant's row throws."],
  ["Interactive db.$transaction(async (tx) => …)", "tx is filtered too."],
  ["Any query without a tenant", "Throws."],
  ["Tables without tenantId, and the tenant list tables", "Never filtered."],
];

export default function TenantPrismaPage() {
  return (
    <>
      <div className="mb-2 flex flex-wrap gap-2">
        <ComingSoonBadge />
        <span className="rounded-full bg-gray-800 px-2.5 py-0.5 text-xs font-semibold text-white">Preview</span>
      </div>
      <h1>@node-tenant/tenant-prisma</h1>
      <p>
        Prisma support. It filters your Prisma queries by tenant. <strong>Not released yet</strong> — don&apos;t use it
        in production. For a stable setup today, use the <Link href="/docs/quick-start">MongoDB quick start</Link>.
      </p>

      <h2 id="setup">Setup (Express + Prisma + PostgreSQL)</h2>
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
        Tenants are saved in the <code>tenants</code> table. tenant-storage-prisma is also a preview.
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
      <Explain>Rahul was deleted, then the Acme tenant. Child tables go before parent tables.</Explain>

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

      <h2 id="status">Status</h2>
      <ul>
        <li>The examples on this page run on a real Prisma client in the test suite.</li>
        <li>
          The schema and database strategies are tested on PostgreSQL 16 (Prisma 5, 6 and 7). On Prisma 7 with the
          schema strategy, set <code>search_path</code> on the connection so raw SQL uses the tenant&apos;s schema (see the
          package README).
        </li>
        <li>The full app is in <code>examples/express-prisma-postgres</code>.</li>
      </ul>
    </>
  );
}
