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
      <CodeBlock title="create.js" code={taskCreate} />
      <Explain>Initech now exists. New tenants start as <code>active</code>.</Explain>
      <p>A slug may only use lowercase letters, digits and <code>_</code>:</p>
      <CodeBlock title="create-invalid.js" code={taskCreateInvalid} />
      <Explain>The dash in <code>bad-corp</code> is not allowed. Nothing was saved.</Explain>

      <h2 id="list">List tenants</h2>
      <CodeBlock title="list.js" code={taskList} />
      <Explain>You read every tenant from the <code>tenants</code> collection.</Explain>

      <h2 id="run-as">Run code as a tenant</h2>
      <p>Scripts and cron jobs have no request. Pick the tenant yourself:</p>
      <CodeBlock title="run-as.js" code={taskRunAs} />
      <Explain>Inside <code>runAsTenant</code>, every query belongs to Initech. Always use <code>await</code> inside it.</Explain>

      <h2 id="permissions">Check permissions</h2>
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
