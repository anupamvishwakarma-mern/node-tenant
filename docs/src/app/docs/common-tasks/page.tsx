import type { Metadata } from "next";
import { CodeBlock } from "@/components/CodeBlock";
import { Explain } from "@/components/Explain";
import {
  taskCheck,
  taskCreate,
  taskCreateInvalid,
  taskDelete,
  taskList,
  taskRunAs,
  taskShare,
  taskShareExpiry,
} from "@/content/snippets";

export const metadata: Metadata = { title: "Common Tasks — node-tenant" };

export default function CommonTasksPage() {
  return (
    <>
      <h1>Common Tasks</h1>
      <p>
        These examples use the files from the 5-Minute Quick Start. Save each one as a file in the same folder. Run it
        with <code>node file.js</code>. Run them in order: each one builds on the one before. After the quick start, Acme and Globex already exist.
      </p>

      <h2 id="create">Create a tenant</h2>
      <p>
        <strong>When?</strong> A new customer signs up. <strong>Where?</strong> In your sign-up route or an admin script.{" "}
        <strong>Why first?</strong> Until the tenant is in the list, every request for it gets 401.
      </p>
      <CodeBlock title="create.js" code={taskCreate} />
      <Explain>Initech now exists. New tenants start as <code>active</code>.</Explain>
      <p>A slug may only use lowercase letters, digits and <code>_</code>:</p>
      <CodeBlock title="create-invalid.js" code={taskCreateInvalid} />
      <Explain>The dash in <code>bad-corp</code> is not allowed. Nothing was saved.</Explain>

      <h2 id="list">List tenants</h2>
      <p>
        <strong>When?</strong> You build an admin page, or a nightly job that visits every customer. <strong>Careful:</strong>{" "}
        this list names all your customers. Show it to your own staff only.
      </p>
      <CodeBlock title="list.js" code={taskList} />
      <Explain>You read every tenant from the <code>tenants</code> collection.</Explain>

      <h2 id="run-as">Run code as a tenant</h2>
      <p>
        <strong>Why?</strong> In a request, the address says which tenant it is. A script has no address, so the library
        can&apos;t guess. Without a tenant, queries throw.
      </p>
      <p>Scripts and cron jobs have no request. Pick the tenant yourself:</p>
      <CodeBlock title="run-as.js" code={taskRunAs} />
      <Explain>Inside <code>runAsTenant</code>, every query belongs to Initech. Always use <code>await</code> inside it.</Explain>

      <h2 id="permissions">Check permissions</h2>
      <p>
        <strong>Why?</strong> Tenants are fully apart by default. Sometimes two customers work together, for example a shop
        and its accountant. A share opens one thing, for one tenant, at one level.
      </p>
      <p>One tenant can share a resource with another tenant. First, share it:</p>
      <CodeBlock title="share.js" code={taskShare} />
      <Explain>Acme gave Initech <code>read</code> access to one report.</Explain>
      <p>Now check what Initech may do:</p>
      <CodeBlock title="check.js" code={taskCheck} />
      <Explain>
        Initech may read the report. It may not write it. Levels: <code>read</code> &lt; <code>write</code> &lt;{" "}
        <code>admin</code> &lt; <code>owner</code>.
      </Explain>
      <p>A share can end on its own. Add <code>expiresAt</code>:</p>
      <CodeBlock title="share-expiry.js" code={taskShareExpiry} />
      <Explain>
        The <code>live</code> report is readable for one more hour. The <code>old</code> share already expired, so it
        gives no access.
      </Explain>

      <h2 id="delete">Delete a tenant</h2>
      <p>
        <strong>When?</strong> A customer leaves for good. <strong>Only a pause?</strong> Set the status to{" "}
        <code>suspended</code>. The customer then gets 403, and the data stays. A delete can&apos;t be undone, so make a
        backup first.
      </p>
      <CodeBlock title="delete.js" code={taskDelete} />
      <Explain>
        Initech had one user, Priya. <code>deleteData: true</code> deleted her, then the tenant. Acme and Globex were not
        touched.
      </Explain>
      <p>
        Without <code>{'{ deleteData: true }'}</code>, only the tenant record is deleted and its users stay. To keep one
        model&apos;s data (for example invoices), use <code>tenantIdPlugin</code> with{" "}
        <code>{'{ deleteWithTenant: false }'}</code>.
      </p>
    </>
  );
}
