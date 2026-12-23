---
"@node-tenant/ai": minor
---

Rewrite tenant-ai as a secure, bring-your-own-AI data gateway: `createTenantAI({ tenant, models })`, `ai.ask(question, { llm, user })`, `ai.query(plan, { user })`, `ai.preview()`. Auto-discovers Mongoose models and Prisma delegates, hides sensitive fields, validates every plan, scopes it to the tenant from the request context, enforces limits and permissions, and audits every call. No AI SDK is bundled; the old Anthropic-based `TenantAI` class is removed.

Also: PII redaction strategies (`mask` / `hash` / `drop`) and `detectPII`; business `definitions`; tenant-scoped knowledge search (`createTenantKnowledge`) and conversation history; write actions that the AI can only propose and a person approves (`writes`, `ai.approve`). Subpath exports (one package, nothing extra to install from us): `@node-tenant/ai/openai`, `/anthropic`, `/gemini` (ready `llm` functions; they import no provider SDK, you pass your own client) and `/mcp` (MCP server, each session bound to one tenant and user; needs the optional peer `@modelcontextprotocol/sdk`).
