import Link from "next/link";
import type { Metadata } from "next";
import { CodeBlock } from "@/components/CodeBlock";
import { Explain, TermsBox } from "@/components/Explain";
import { AiNext, AiNotice, aiTerms } from "@/components/AiDocs";
import {
  aiAsk,
  aiCurl,
  aiInstall,
  aiInstallOpenai,
  aiJs,
  aiPreview,
  aiQuery,
  aiServerRoute,
  aiTestLlm,
  aiTree,
} from "@/content/snippets";

export const metadata: Metadata = { title: "AI Quick Start — @node-tenant/ai — node-tenant" };

export default function AiQuickStartPage() {
  return (
    <>
      <AiNotice />
      <h1>AI Quick Start</h1>
      <p>
        You will add an AI chat to the app from the <Link href="/docs/quick-start">5-Minute Quick Start</Link>. A user
        of Acme asks a question. Your AI answers with Acme&apos;s data only. You write no query code.
      </p>
      <TermsBox terms={aiTerms} />

      <h2 id="files">Your files</h2>
      <p>Start from the quick start folder. You add two files:</p>
      <CodeBlock code={aiTree} />

      <h2 id="install">1. Install</h2>
      <CodeBlock code={aiInstall} />
      <Explain>@node-tenant/ai has no AI library inside. You pick your own AI later.</Explain>

      <h2 id="gateway">2. Create the gateway</h2>
      <CodeBlock title="ai.js" code={aiJs} />
      <Explain>
        The AI may read the <code>User</code> model, and nothing else. @node-tenant/ai reads its fields from your Mongoose
        schema.
      </Explain>

      <h2 id="preview">3. See what the AI can see</h2>
      <p>Always check this before you connect an AI:</p>
      <CodeBlock title="preview.js" code={aiPreview} />
      <Explain>
        The AI may read <code>name</code>, <code>email</code> and <code>id</code>. It never sees{" "}
        <code>tenantId</code>. Fields named like <code>password</code> or <code>token</code> would be hidden too.
      </Explain>

      <h2 id="query">4. Run a query plan yourself</h2>
      <p>
        An AI never writes SQL or Mongo code. It sends a small JSON <strong>query plan</strong>. You can send one
        yourself:
      </p>
      <CodeBlock title="query.js" code={aiQuery} />
      <Explain>
        The gateway checked the plan, added Acme&apos;s tenant from <code>runAsTenant</code>, and read Acme&apos;s users.
        The <code>user</code> needs <code>read</code> permission.
      </Explain>

      <h2 id="ask">5. Ask a question with a pretend AI</h2>
      <p>This tiny pretend AI lets you try the full flow without an AI account:</p>
      <CodeBlock title="test-llm.js" code={aiTestLlm} />
      <Explain>
        A real AI works the same way. First it asks for data with the <code>query_data</code> tool. Then it answers
        from what it got.
      </Explain>
      <CodeBlock title="ask.js" code={aiAsk} />
      <Explain>
        <code>ai.ask()</code>{" "}sent the question to the AI, ran its query plan for Acme, gave the rows back, and returned
        the AI&apos;s answer.
      </Explain>

      <h2 id="real-ai">6. Use a real AI in your Express app</h2>
      <p>Install the OpenAI library. The OpenAI connector is already inside @node-tenant/ai:</p>
      <CodeBlock code={aiInstallOpenai} />
      <CodeBlock title="server.js (add this)" code={aiServerRoute} />
      <Explain>
        <code>tenant.middleware()</code> found the tenant from the subdomain. The route checked that the logged-in user
        belongs to it. <code>ai.ask()</code> uses that tenant. The question can never change it.
      </Explain>
      <p>
        <strong>Don&apos;t skip the 403 check.</strong>{" "}A subdomain or a header is not a login. Anyone can type{" "}
        <code>globex.localhost</code>. The check makes sure an Acme user only ever asks about Acme.
      </p>
      <p>
        <code>req.user</code>{" "}comes from your login code (for example Passport or a session). Store each user&apos;s
        tenant id on the user. @node-tenant/ai never takes the user from the question. Try it:
      </p>
      <CodeBlock code={aiCurl} />
      <p>
        Want Anthropic, Gemini or a local model? See <Link href="/docs/tenant-ai/providers">AI providers</Link>. You
        change two lines.
      </p>

      <h2 id="what-happened">What happened?</h2>
      <ul>
        <li>You listed one model. @node-tenant/ai built a safe tool for the AI from it.</li>
        <li>The AI sent a query plan. The gateway checked it and ran it for Acme only.</li>
        <li>The tenant came from the request, never from the AI. Every query went to your audit log.</li>
      </ul>
      <AiNext current="/docs/tenant-ai/quick-start" />
    </>
  );
}
