import Link from "next/link";
import type { Metadata } from "next";
import { CodeBlock } from "@/components/CodeBlock";
import { Explain } from "@/components/Explain";
import {
  dbJs,
  modelsJs,
  quickStartInstall,
  quickStartRun,
  quickStartTree,
  quickStartTry,
  serverJs,
  tenantJs,
} from "@/content/snippets";

export const metadata: Metadata = {
  title: "5-Minute Quick Start — node-tenant",
  description: "Build a multi-tenant Express + MongoDB API in 5 minutes.",
};

export default function QuickStartPage() {
  return (
    <>
      <h1>5-Minute Quick Start</h1>
      <p>You need Node.js 20+ and MongoDB on <code>mongodb://127.0.0.1:27017</code>. You will create 4 files:</p>
      <CodeBlock title="folder structure" code={quickStartTree} />

      <h2 id="install">1. Install</h2>
      <CodeBlock title="terminal" code={quickStartInstall} />
      <Explain>You created a project and installed Express, Mongoose and 3 node-tenant packages.</Explain>

      <h2 id="db">2. db.js</h2>
      <CodeBlock title="db.js" code={dbJs} />
      <Explain>The app connects to one MongoDB database. All tenants share it. Output: nothing yet.</Explain>

      <h2 id="models">3. models.js</h2>
      <CodeBlock title="models.js" code={modelsJs} />
      <Explain>
        Every user gets a <code>tenantId</code>. Every <code>User</code> query is filtered by the current tenant.
      </Explain>

      <h2 id="tenant">4. tenant.js</h2>
      <CodeBlock title="tenant.js" code={tenantJs} />
      <Explain>
        This is the whole multi-tenant setup. The tenant comes from the subdomain: <code>acme.localhost</code> → tenant{" "}
        <code>acme</code>.
      </Explain>

      <h2 id="server">5. server.js</h2>
      <CodeBlock title="server.js" code={serverJs} />
      <Explain>
        <code>POST /tenants</code> creates a company. After <code>tenant.middleware()</code>, every route knows the
        current tenant.
      </Explain>

      <h2 id="test">6. Run and test</h2>
      <CodeBlock title="terminal 1" code={quickStartRun} />
      <p>Open a second terminal:</p>
      <CodeBlock title="terminal 2" code={quickStartTry} />
      <Explain>Acme sees Rahul. Globex sees nothing. Both use the same database.</Explain>
      <p>Windows PowerShell: use <code>curl.exe</code> instead of <code>curl</code>. Or use Postman / Thunder Client.</p>

      <h2 id="what-happened">What happened?</h2>
      <ul>
        <li><code>tenant.middleware()</code> read the subdomain (<code>acme</code>) and found the tenant.</li>
        <li><code>tenantIdPlugin</code> saved Acme&apos;s id on Rahul and filtered every <code>User.find()</code>.</li>
        <li>Globex asked for users and got <code>[]</code>. It can never see Acme&apos;s data.</li>
      </ul>

      <div className="not-prose mt-8 rounded-lg border border-[#087ea4]/40 bg-[#e6f6fc] p-4 text-sm text-gray-800">
        <strong>Using PostgreSQL, MySQL or SQL Server?</strong> Same steps. Use <code>tenant.db()</code> instead of a
        Mongoose model, and change only <code>tenant.js</code>. See{" "}
        <Link href="/docs/switching-databases" className="font-semibold text-[#087ea4] hover:underline">
          Switching Databases
        </Link>
        .
      </div>
    </>
  );
}
