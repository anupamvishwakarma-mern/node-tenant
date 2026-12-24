# @node-tenant/ai

> Renamed from `@node-tenant/tenant-ai` on 2026-12-10 (never published under the old name).
> No version was published before `0.1.0-beta.0`. The `0.1.1` entry that was here only recorded a tenant-core update inside the repo, so it is removed.

## 0.1.0-beta.1

- The docs links on the npm page and in the README now open https://node-tenant.com. The old address no longer works.
- Needs `@node-tenant/tenant-core` 0.3.2 or later.
- No API changes.

## 0.1.0-beta.0

First public beta, on the npm `beta` tag: `npm install @node-tenant/ai@beta`. The API can still change before 1.0.

- `createTenantAI({ tenant, models })`: a gateway between your own AI model and the current tenant's data. Mongoose models and Prisma delegates are found automatically.
- `ai.ask(question, { llm, user })` and `ai.query(plan, { user })`: one fixed tool, `query_data`. Plans are checked (models, fields, operators, limits, joins, permissions) and scoped to the tenant from the request context. A plan that names a tenant is refused.
- Sensitive fields hidden automatically; `hide`, `redact` (`mask` / `hash` / `drop`) and `detectPII`.
- Business `definitions`, a tenant knowledge base (`createTenantKnowledge`), and write actions that wait for a person's approval (off by default).
- Every call, allowed or refused, is audited; filter values are HMAC-hashed.
- Subpaths: `/openai`, `/anthropic`, `/gemini` (no provider SDK bundled) and `/mcp` (needs `@modelcontextprotocol/sdk`).
- Needs `@node-tenant/tenant-core` 0.3.1 or later.
