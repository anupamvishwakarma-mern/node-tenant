# @node-tenant/ai

> Renamed from `@node-tenant/tenant-ai` on 2026-12-10 (never published under the old name).
> No version was published before `0.1.0-beta.0`. The `0.1.1` entry that was here only recorded a tenant-core update inside the repo, so it is removed.

## 0.1.0-beta.4

- More names are hidden by default: MFA/TOTP, tax and national ids, licence, recovery and backup codes, security questions. Use `unhide` if you need one.
- A field name in `rowFilters` that does not exist is now an error.
- Requires `tenant-core` 0.3.4. No change to this package's own code.

## 0.1.0-beta.3

- Requires `tenant-core` 0.3.3 (security fixes). No change to the AI package's own code.

## 0.1.0-beta.2

Security fixes. Update from 0.1.0-beta.0 / beta.1.

- **Prisma 7 is refused at startup** (peer range is now `>=5 <7`). Its data model does not describe relations, so an approved write could link to another tenant's record.
- Rate limits: a refused call no longer counts against the tenant, so one user can't block everyone else.
- Approved Mongoose updates run the schema validators.
- More secret and personal field names are hidden (`pwd`, `pin`, `dob`, `salary`, `accountNumber`, `clientsecret`, ...). Use `unhide` to show one again.
- With `detectPII` on, `contains` / `gt` / `lt` on text fields are refused; long text is scanned before it is cut.
- A proposal is refused at approval if the record changed in the meantime.

**Behaviour changes to check:** the two items above on hidden names and `detectPII`; `ask()` now hands `PERMISSION_DENIED` back to the AI instead of throwing (it is still audited).

Also:

- New options: `rowFilters` (soft delete), `onlyFields`, `unhide`, `piiSearchable`, `writes.allowSelfApproval`.
- `contains` treats `%`, `_` and `[` as ordinary characters on SQL databases (SQLite refuses `%` and `_`).
- A to-one Prisma reference into another tenant reads as "no record" instead of failing the query.
- Refused plans are audited with their model, fields and operators.
- Better PII patterns: `a [at] b.com`, lowercase PAN; dates and reference numbers are no longer read as phones.
- The knowledge stores warn when a tenant has more chunks than are searched.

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
