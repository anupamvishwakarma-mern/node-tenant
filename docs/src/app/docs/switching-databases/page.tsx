import Link from "next/link";
import type { Metadata } from "next";
import { About, Theory } from "@/components/About";
import { CodeBlock } from "@/components/CodeBlock";
import { Explain } from "@/components/Explain";
import { anyAppJs, anyTenantDiff, anyTenantMongo, switchingTry } from "@/content/snippets";

export const metadata: Metadata = {
  title: "Switching Databases — node-tenant",
  description: "Move from MongoDB to PostgreSQL by changing one file.",
};

export default function SwitchingDatabasesPage() {
  return (
    <>
      <h1>Switching Databases</h1>
      <p>
        You can move your app from one database to another. Only <code>tenant.js</code> changes. Your routes stay the
        same.
      </p>

      <About page="switching-databases" />

      <h2 id="what-changes">The 3 things that can change</h2>
      <ol>
        <li><strong>The import line</strong> — a different adapter package.</li>
        <li><strong>The factory name</strong> — for example <code>createMongoAdapter</code> becomes <code>createPostgresAdapter</code>.</li>
        <li>
          <strong>Supported strategies</strong> — check the <Link href="/docs/database-support">Database Support</Link> table.
        </li>
      </ol>
      <p>Nothing else.</p>

      <h2 id="setup">tenant.js — the only file that changes</h2>
      <p>The app on MongoDB:</p>
      <CodeBlock title="tenant.js (MongoDB)" code={anyTenantMongo} />
      <p>The same file for PostgreSQL. Lines with <code>-</code> are removed, lines with <code>+</code> are added:</p>
      <CodeBlock title="tenant.js: MongoDB → PostgreSQL" code={anyTenantDiff} />
      <Explain>Two lines changed: the import and the adapter. Everything else is the same.</Explain>

      <h2 id="app">app.js — no change needed</h2>
      <CodeBlock title="app.js (no change needed)" code={anyAppJs} />
      <Explain>
        The routes use <code>tenant.db(&apos;users&apos;)</code>. It works the same on every database, so this file never
        changes.
      </Explain>
      <p>
        <code>server.js</code> — no change needed. It only starts the app.
      </p>

      <h2 id="try">Same requests, same answers</h2>
      <CodeBlock title="terminal" code={switchingTry} />
      <Explain>MongoDB and PostgreSQL gave the same answers to the same requests.</Explain>
      <p>
        Our test suite proves this. It runs this exact <code>app.js</code> on MongoDB and on PostgreSQL and compares
        every response.
      </p>

      <h2 id="orm">Using Mongoose or Prisma?</h2>
      <p>
        Mongoose models only work on MongoDB. Prisma models only work on SQL databases. To switch with one file change, use{" "}
        <code>tenant.db()</code> for your app data. Then only <code>tenant.js</code> changes.
      </p>

      <Theory page="switching-databases" />
    </>
  );
}
