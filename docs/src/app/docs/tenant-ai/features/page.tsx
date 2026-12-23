import type { Metadata } from "next";
import { CodeBlock } from "@/components/CodeBlock";
import { Explain } from "@/components/Explain";
import { AiNext, AiNotice } from "@/components/AiDocs";
import {
  aiApproveOtherTenant,
  aiDefinitionBad,
  aiDefinitions,
  aiDetectPii,
  aiHide,
  aiKnowledge,
  aiKnowledgeProd,
  aiPropose,
  aiRedact,
} from "@/content/snippets";

export const metadata: Metadata = { title: "Hide, redact, definitions, knowledge, writes — @node-tenant/ai — node-tenant" };

export default function AiFeaturesPage() {
  return (
    <>
      <AiNotice />
      <h1>Hide, redact, definitions, knowledge, writes</h1>
      <p>
        Each section adds one option to <code>createTenantAI()</code>. The examples continue from the{" "}
        AI Quick Start and the Security page. Run them in order.
      </p>

      <h2 id="hide">Hide a field</h2>
      <p>A hidden field does not exist for the AI. It can&apos;t read, filter or sort on it.</p>
      <CodeBlock title="hide.js" code={aiHide} />
      <Explain>
        <code>email</code> is gone from the fields list. Use <code>&apos;User.email&apos;</code> for one model, or{" "}
        <code>&apos;email&apos;</code> for every model.
      </Explain>

      <h2 id="redact">Redact a field</h2>
      <p>
        A redacted field is still there, but the AI gets a changed value. There are three ways:{" "}
        <code>mask</code>, <code>hash</code> and <code>drop</code>.
      </p>
      <CodeBlock title="redact.js" code={aiRedact} />
      <Explain>
        <code>mask</code> shows <code>[redacted]</code>. <code>hash</code>{" "}gives the same code for the same value, so the
        AI can still count &quot;same customer&quot;. <code>drop</code> removes the key.
      </Explain>
      <p>
        The AI may not filter, sort or group on a redacted field. That stops it from guessing the value one letter at a
        time. If you hide or redact a reference (like an order&apos;s <code>userId</code>), the AI also can&apos;t join
        that relation. Otherwise the joined record&apos;s id would show the value.
      </p>

      <h2 id="pii">Find personal data in free text</h2>
      <p>Customers type emails and phone numbers into notes and tickets. <code>detectPII</code> finds them:</p>
      <CodeBlock title="pii.js" code={aiDetectPii} />
      <Explain>
        The email and phone number were replaced before the AI saw the text. <code>r.redacted</code> says what kind was
        found, never the value.
      </Explain>
      <p>
        It looks for email, phone, card (checked with the Luhn test), IBAN, Aadhaar, PAN and SSN. Pattern matching can
        miss things. Hide fields you know are private; don&apos;t rely on this alone.
      </p>

      <h2 id="definitions">Business definitions</h2>
      <p>
        Your team says &quot;active user&quot; or &quot;big order&quot;. Write the meaning once. The AI uses the name and
        gets the same answer every time.
      </p>
      <CodeBlock title="definitions.js" code={aiDefinitions} />
      <Explain>
        The AI sent <code>definition: &apos;company user&apos;</code>. @node-tenant/ai turned it into a checked filter and ran
        it for Acme.
      </Explain>
      <p>
        A definition looks like <code>Model where field = value and field2 &gt; 10</code>. It also understands{" "}
        <code>in (a, b)</code>, <code>is null</code>, <code>contains</code> and <code>in last 30 days</code>. It has no{" "}
        <code>or</code>: write two definitions. @node-tenant/ai checks every definition when your app starts:
      </p>
      <CodeBlock title="definition-bad.js" code={aiDefinitionBad} />
      <Explain>A definition may not use the tenant field. The app refuses to start, so the mistake never reaches users.</Explain>

      <h2 id="knowledge">Search your documents (knowledge)</h2>
      <p>
        The AI can also search text: help pages, policies, product notes. Each tenant has its own documents. An{" "}
        <strong>embedding</strong> turns text into a list of numbers, so similar texts get similar numbers.
      </p>
      <CodeBlock title="knowledge.js" code={aiKnowledge} />
      <Explain>
        The search text matched Globex&apos;s note word for word. Still, Acme only got Acme&apos;s document. The tenant
        filter runs before the search, not after.
      </Explain>
      <p>
        With <code>knowledge</code> set, the AI gets a second tool, <code>search_knowledge</code>. You can also give
        a chunk a <code>permission</code> or <code>tags</code>, so only some users find it. For a real app, store chunks
        in MongoDB and use a real embedding model:
      </p>
      <CodeBlock title="knowledge.js (production)" code={aiKnowledgeProd} />
      <Explain>
        The store adds the tenant filter inside the MongoDB query. It ranks at most 2000 chunks per search. For larger
        document sets, write a store on a vector database with the same tenant filter.
      </Explain>

      <h2 id="writes">Let the AI suggest changes (writes)</h2>
      <p>
        Writes are <strong>off</strong>{" "}by default. When you turn them on, the AI still can&apos;t change data. It can
        only <em>propose</em>{" "}a change. A person approves it in your app.
      </p>
      <CodeBlock title="propose.js" code={aiPropose} />
      <Explain>
        After the proposal, the name did not change. After the approval, it did. The approver needs{" "}
        <code>write</code> permission.
      </Explain>
      <p>Approving runs once. An action of another tenant can&apos;t be approved:</p>
      <CodeBlock title="approve-other-tenant.js" code={aiApproveOtherTenant} />
      <Explain>Globex can&apos;t see Acme&apos;s pending action, so it gets NOT_FOUND.</Explain>
      <p>The rules for writes:</p>
      <ul>
        <li>Only the models, actions and fields you list in <code>allow</code>.</li>
        <li>One record per action, found by id and tenant. No deletes.</li>
        <li>The id and tenant field can never be written.</li>
        <li>A reference (like an order&apos;s userId) must point at a record of the same tenant.</li>
        <li>Actions expire after 15 minutes. List open ones with <code>ai.pendingActions()</code>.</li>
      </ul>
      <AiNext current="/docs/tenant-ai/features" />
    </>
  );
}
