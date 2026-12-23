import type { Metadata } from "next";
import { CodeBlock } from "@/components/CodeBlock";
import { Explain } from "@/components/Explain";
import { AiNext, AiNotice } from "@/components/AiDocs";
import { aiAnthropic, aiGemini, aiLocal, aiMcp, aiServerRoute } from "@/content/snippets";

export const metadata: Metadata = { title: "AI providers and MCP — @node-tenant/ai — node-tenant" };

const packages: Array<[string, string, string]> = [
  ["@node-tenant/ai/openai", "openai", "OpenAI, and local servers with the OpenAI format (Ollama, vLLM, LM Studio)"],
  ["@node-tenant/ai/anthropic", "@anthropic-ai/sdk", "Anthropic Claude"],
  ["@node-tenant/ai/gemini", "@google/genai", "Google Gemini"],
  ["@node-tenant/ai/mcp", "@modelcontextprotocol/sdk", "AI agents that speak MCP (Claude Desktop, IDEs)"],
];

export default function AiProvidersPage() {
  return (
    <>
      <AiNotice />
      <h1>AI providers and MCP</h1>
      <p>
        @node-tenant/ai has no AI library inside. It is one package. Each AI has its own import path, a{" "}
        <strong>subpath</strong>{" "}like <code>@node-tenant/ai/openai</code>. It turns your AI library into an{" "}
        <code>llm</code> function. You install the AI library yourself, and you keep your own API key and client.
      </p>
      <table>
        <thead>
          <tr>
            <th>Import from</th>
            <th>You install</th>
            <th>For</th>
          </tr>
        </thead>
        <tbody>
          {packages.map(([pkg, sdk, forWhat]) => (
            <tr key={pkg}>
              <td>
                <code>{pkg}</code>
              </td>
              <td>
                <code>{sdk}</code>
              </td>
              <td>{forWhat}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2 id="openai">OpenAI</h2>
      <p>This is the route from the AI Quick Start:</p>
      <CodeBlock title="server.js" code={aiServerRoute} />
      <Explain>
        <code>openaiLLM()</code> wraps your OpenAI client. The rest of your code never changes when you switch provider.
      </Explain>

      <h2 id="anthropic">Anthropic</h2>
      <CodeBlock code={aiAnthropic} />
      <Explain>Replace the <code>llm</code> line in server.js with these lines. Nothing else changes.</Explain>

      <h2 id="gemini">Google Gemini</h2>
      <CodeBlock code={aiGemini} />
      <Explain>Same idea: a client and a model name. The connector handles Gemini&apos;s message format.</Explain>

      <h2 id="local">A local model</h2>
      <p>A local model runs on your own server, so the data never leaves it.</p>
      <CodeBlock code={aiLocal} />
      <Explain>
        Ollama speaks the OpenAI format, so the OpenAI connector works. Pick a model that supports tool calls.
      </Explain>

      <h2 id="mcp">MCP for AI agents</h2>
      <p>
        <strong>MCP</strong>{" "}(Model Context Protocol) is a standard way for AI apps to call tools. With it, an agent
        like Claude Desktop can query a tenant&apos;s data through @node-tenant/ai.
      </p>
      <CodeBlock title="mcp.js" code={aiMcp} />
      <Explain>
        Each API key belongs to one tenant and one user. <code>authenticate</code>{" "}runs on every request, so a session
        can&apos;t switch to another tenant.
      </Explain>
      <ul>
        <li>The tenant comes from the API key, never from a tool argument.</li>
        <li>
          The key needs the <code>tenant-ai:read</code> scope. Your key is not passed on to anything else.
        </li>
        <li>
          Requests from a browser origin not in <code>allowedOrigins</code> are refused.
        </li>
      </ul>
      <AiNext current="/docs/tenant-ai/providers" />
    </>
  );
}
