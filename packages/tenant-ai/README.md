# @node-tenant/ai (beta)

**Let your users ask an AI about their own data, without the AI ever touching your database or another tenant's data.**

`@node-tenant/ai` is a gateway between an AI model you choose (OpenAI, Anthropic, Gemini, a local model, or an MCP client) and the data of the **current tenant**. The AI never gets a database connection, a connection string, or a query language. It can only call a few fixed tools with structured arguments, and the gateway checks every call before anything runs:

```
Your user's question → your AI model → @node-tenant/ai (checks + tenant scope) → your database
```

> **Beta.** The API can still change before 1.0. Install it with the `beta` tag, and pin the exact version in production.

- The tenant comes from the request context (`@node-tenant/tenant-core`), never from the AI. A plan that names a tenant is refused.
- Read-only by default. Writes are off unless you turn them on per model and field, and every write waits for a person to approve it.
- Sensitive fields (passwords, tokens, ...) are hidden automatically; you can hide, mask or hash more.
- Every call, allowed or refused, goes to the audit log. Filter values are hashed, never stored.
- Works with Mongoose models and Prisma delegates. No AI SDK is bundled: bring your own.

## Install

```bash
npm install @node-tenant/ai@beta
```

You also need `@node-tenant/tenant-core` (0.3.2 or later) with Mongoose or Prisma 5 / 6 (Prisma 7 is not supported yet), as in the [5-Minute Quick Start](https://node-tenant.com/docs/quick-start). This guide starts from that app:

```
my-tenant-app/
├── db.js         from the quick start
├── models.js     from the quick start
├── tenant.js     from the quick start
├── server.js     from the quick start (you add one route)
├── ai.js         NEW: the AI gateway
└── test-llm.js   NEW: a pretend AI, for trying without an AI account
```

## 1. The gateway

```js
// ai.js — the AI gateway. List the models the AI may read.
import { createTenantAI } from '@node-tenant/ai';
import { tenant } from './tenant.js';
import { User } from './models.js';

export const ai = createTenantAI({ tenant, models: [User] });
```

## 2. Try it without an AI account

A pretend AI that calls the gateway's `query_data` tool, then answers from the rows it got back:

```js
// test-llm.js — a pretend AI, so you can try @node-tenant/ai without an AI account.
// Round 1: it asks the gateway for the user names. Round 2: it answers from the data.
export async function testLLM({ messages }) {
  const last = messages[messages.length - 1];
  if (last.role !== 'tool') {
    return { toolCalls: [{ id: 'call-1', name: 'query_data', arguments: { model: 'User', select: ['name'] } }] };
  }
  const data = JSON.parse(last.content); // what the gateway sent back
  const names = data.result.rows.map((u) => u.name);
  return { text: 'Users: ' + names.join(', ') };
}
```

```js
import './db.js';
import { tenant } from './tenant.js';
import { ai } from './ai.js';
import { testLLM } from './test-llm.js';

const user = { id: 'admin-1', permission: 'read' };
const answer = await tenant.runAsTenant('acme', () =>
  ai.ask('Who are our users?', { llm: testLLM, user }),
);
console.log(answer);
// Output: Users: Rahul
```

## 3. A real AI in your Express app

```bash
npm install openai
```

```js
// server.js — add this route AFTER app.use(tenant.middleware())
import OpenAI from 'openai';
import { openaiLLM } from '@node-tenant/ai/openai';
import { ai } from './ai.js';

// new OpenAI() reads OPENAI_API_KEY from the environment
const llm = openaiLLM({ client: new OpenAI(), model: 'gpt-5' });

// FOR TRYING IT ONLY: signs every request in as an Acme user. Replace it with your real login.
if (process.env.NODE_ENV !== 'production') {
  const acme = await tenant.getTenant('acme');
  app.use((req, res, next) => {
    req.user = { id: 'demo-user', tenantId: acme.id, role: 'member' };
    next();
  });
}

app.post('/ask', async (req, res) => {
  // Anyone can type another subdomain or header. Check the logged-in user belongs to THIS tenant.
  // (req.user comes from YOUR login; tenant is already imported in server.js)
  if (!req.user || req.user.tenantId !== tenant.current().id) {
    return res.status(403).json({ error: 'FORBIDDEN' });
  }
  // The user comes from YOUR login, never from the request body
  const user = { id: req.user.id, permission: req.user.role === 'admin' ? 'admin' : 'read' };
  try {
    const answer = await ai.ask(req.body.question, { llm, user });
    res.json({ answer });
  } catch (err) {
    res.status(400).json({ error: err.code });
  }
});
```

Other providers, same `ai.ask()`:

```js
// npm install @anthropic-ai/sdk
import Anthropic from '@anthropic-ai/sdk';
import { anthropicLLM } from '@node-tenant/ai/anthropic';

// new Anthropic() reads ANTHROPIC_API_KEY
const llm = anthropicLLM({ client: new Anthropic(), model: 'claude-opus-5-5' });
```

```js
// npm install @google/genai
import { GoogleGenAI } from '@google/genai';
import { geminiLLM } from '@node-tenant/ai/gemini';

// new GoogleGenAI({}) reads GEMINI_API_KEY
const llm = geminiLLM({ client: new GoogleGenAI({}), model: 'gemini-2.5-pro' });
```

```js
// A local model with Ollama (or vLLM, LM Studio): they speak the OpenAI format
import OpenAI from 'openai';
import { openaiLLM } from '@node-tenant/ai/openai';

const client = new OpenAI({ baseURL: 'http://localhost:11434/v1', apiKey: 'ollama' });
const llm = openaiLLM({ client, model: 'llama3.1' });
```

## The other tenant's data stays out of reach

The request is for Acme. Whatever the AI puts in its plan, it gets Acme's rows or nothing:

```js
import './db.js';
import { tenant } from './tenant.js';
import { ai } from './ai.js';

const user = { id: 'admin-1', permission: 'read' };
const globex = await tenant.getTenant('globex');

// The request is for Acme. A fooled (or hostile) AI tries to read Globex's users.
const attacks = [
  { model: 'User', tenantId: globex.id },
  { model: 'User', filters: [{ field: 'tenantId', op: 'eq', value: globex.id }] },
  { model: 'User', filters: [{ field: 'email', op: 'contains', value: 'globex' }] },
];
for (const plan of attacks) {
  try {
    const r = await tenant.runAsTenant('acme', () => ai.query(plan, { user }));
    console.log('rows:', r.rows.length);
  } catch (err) {
    console.log('refused:', err.code);
  }
}
// Output:
// refused: INVALID_PLAN
// refused: INVALID_PLAN
// rows: 0
```

## Production

```js
// ai.js — production setup
import mongoose from 'mongoose';
import { tenantIdPlugin } from '@node-tenant/tenant-mongoose';
import { createTenantAI } from '@node-tenant/ai';
import { tenant } from './tenant.js';

// 1. A second connection with a database user that can ONLY read
const readOnly = mongoose.createConnection(process.env.MONGO_READONLY_URI);
const userSchema = new mongoose.Schema({ name: String, email: String });
userSchema.plugin(tenantIdPlugin);
const User = readOnly.model('User', userSchema);

export const ai = createTenantAI({
  tenant,
  models: [User],
  readOnlyConnection: true,                // you promise step 1; production refuses to start without it
  auditHashKey: process.env.AI_AUDIT_KEY, // same audit hashes after a restart
  redact: { email: 'hash' },
  detectPII: true,
});
```

## Control what the AI sees

```ts
createTenantAI({
  tenant,
  models: [User, Order],
  rowFilters: { User: { deletedAt: null } },        // soft delete: added to every read, join and write
  onlyFields: { User: ['name', 'createdAt'] },      // allow-list: every other field is hidden
  unhide: ['Order.salary'],                         // show a field hidden only because of its name
  detectPII: true,
  piiSearchable: ['Order.status'],                  // text fields that may still use contains / gt / lt
  writes: { allow: { Order: { update: ['status'] } }, allowSelfApproval: false },
});
```

Know these limits:

- **Query middleware does not run.** `pre(/^find/)` hooks and Prisma extensions are skipped, so put soft delete in `rowFilters`. Mongoose does not convert types there: pass real `Date` and `ObjectId` values. Approved updates run schema validators, but not `save` or `findOneAndUpdate` hooks.
- **`detectPII` is pattern matching.** It can miss things, and can mask a long order number as a phone number. While it is on, `contains`, `gt` and `lt` are refused on text fields.
- **Hidden-by-name is a safety net,** not a guarantee. Check `ai.preview()`, or use `onlyFields`.
- **`readOnlyConnection: true` is your promise.** The gateway can't check it; use a read-only database user.
- **Only the `tenantId` strategy** works (not schema or database per tenant).
- **With more than one server,** rate limits are per process; pass your own `history` and `writes.store`.
- **SQLite:** `contains` can't search for `%` or `_`.

## Beta feedback

Tried it? It helps a lot, even if it did not work for you:

- 💬 **Feedback (3 minutes):** https://github.com/anupamvishwakarma-mern/node-tenant/discussions/new?category=beta-feedback
- 🐞 **Bug:** https://github.com/anupamvishwakarma-mern/node-tenant/issues/new?template=ai-beta-bug.yml
- 🔒 **Security problem** (one tenant sees another tenant's data, a check can be bypassed): report it privately, never in a public issue: https://github.com/anupamvishwakarma-mern/node-tenant/security/advisories/new

## More

- Docs: https://node-tenant.com/docs/tenant-ai (security model, redaction, business definitions, knowledge base, write approvals, MCP)
- Code: https://github.com/anupamvishwakarma-mern/node-tenant
- Subpaths: `@node-tenant/ai/openai`, `/anthropic`, `/gemini`, `/mcp` (`/mcp` needs `@modelcontextprotocol/sdk`)

## License

MIT
