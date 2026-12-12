// MCP server tests.
// 1. The whole Phase 1 security suite with every ai.query() going through a REAL MCP client →
//    MCP server (in-memory transport), on every available database. Each call opens a session
//    bound to the tenant/user of the caller's context; the client never names a tenant.
// 2. Streamable HTTP: authentication, scopes, Origin checks, and "a session cannot switch tenants".
import { createServer, type Server as HttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AIUser, QueryResult, TenantAI } from '../index.js';
import { defineSuiteOnAllBackends } from './all-backends.js';
import { makePrismaBackend, prismaTargets } from './backends.js';
import { ACME_ROWS, GLOBEX_ROWS, makeTenantSetup } from './helpers.js';
import { createTenantAI } from '../gateway.js';
import { createTenantKnowledge } from '../knowledge.js';
import { TenantAIError } from '../errors.js';
import { createTenantAIMcpHttpHandler, createTenantAIMcpServer, type McpIdentity, type McpTenantLike } from '../mcp/index.js';

type ToolResult = { isError?: boolean; content: Array<{ type: string; text: string }> };

function parseToolResult(res: ToolResult): QueryResult {
  const text = res.content[0]!.text;
  const body = JSON.parse(text) as Record<string, unknown>;
  if (res.isError) {
    const e = body['error'] as { code: string; message: string };
    throw new TenantAIError(e.code as never, e.message);
  }
  return { model: body['model'] as string, capped: Boolean(body['capped']), redacted: (body['redacted'] as string[]) ?? [], ...(body['result'] as object) } as QueryResult;
}

async function connectInMemory(ai: TenantAI, tenant: McpTenantLike, identity: McpIdentity) {
  const server = createTenantAIMcpServer({ ai, tenant, identity });
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test-client', version: '1.0.0' });
  await Promise.all([server.connect(a), client.connect(b)]);
  return client;
}

/** A TenantAI whose query() goes through MCP. The identity comes from the caller's tenant context. */
function viaMcp(ai: TenantAI, tenant: McpTenantLike & { current(): { id: string } | undefined }): TenantAI {
  return {
    ...ai,
    async query(plan: unknown, opts: { user: AIUser }) {
      const ctx = tenant.current();
      if (!ctx) return ai.query(plan, opts); // no tenant: an MCP session can't even exist; the gateway itself refuses
      if (!opts?.user) return ai.query(plan, opts);
      const client = await connectInMemory(ai, tenant, { tenant: ctx.id, user: opts.user });
      try {
        const res = (await client.callTool({ name: 'query_data', arguments: plan as Record<string, unknown> })) as ToolResult;
        return parseToolResult(res);
      } finally {
        await client.close();
      }
    },
    async search(text: unknown, opts: { user: AIUser; limit?: number }) {
      const ctx = tenant.current();
      if (!ctx || !opts?.user || !ai.tools().some((t) => t.name === 'search_knowledge')) return ai.search(text, opts);
      const client = await connectInMemory(ai, tenant, { tenant: ctx.id, user: opts.user });
      try {
        const res = (await client.callTool({ name: 'search_knowledge', arguments: { query: text, ...(opts.limit ? { limit: opts.limit } : {}) } })) as ToolResult;
        if (res.isError) parseToolResult(res); // throws the gateway's error
        return (JSON.parse(res.content[0]!.text) as { passages: Awaited<ReturnType<TenantAI['search']>> }).passages;
      } finally {
        await client.close();
      }
    },
  };
}

defineSuiteOnAllBackends({ describe, it, expect, beforeAll, afterAll }, { label: 'mcp', wrapAI: (ai, tenant) => viaMcp(ai, tenant) });

const READER: AIUser = { id: 'user-1', permission: 'read' };

describe('mcp: session binding and HTTP security', () => {
  const target = prismaTargets()[0]!; // SQLite: always available
  const prisma = target.create();
  let setup: Awaited<ReturnType<typeof makeTenantSetup>>;
  let ai: TenantAI;
  let backendModels: unknown[];
  let http: HttpServer;
  let url: URL;
  let handler: ReturnType<typeof createTenantAIMcpHttpHandler>;
  // Server-side credential table: the token decides the tenant, never the client.
  const tokens = new Map<string, McpIdentity>();

  beforeAll(async () => {
    const backend = await makePrismaBackend(prisma, 'mcp-http')();
    setup = await makeTenantSetup();
    await backend.seed(setup.acme.id, ACME_ROWS);
    await backend.seed(setup.globex.id, GLOBEX_ROWS);
    backendModels = backend.models;
    ai = createTenantAI({ tenant: setup.tenant, models: backend.models, limits: { perTenant: false, perUser: false } });
    tokens.set('acme-token', { tenant: setup.acme.id, user: READER, scopes: ['tenant-ai:read'] });
    tokens.set('globex-token', { tenant: setup.globex.id, user: READER, scopes: ['tenant-ai:read'] });
    tokens.set('noscope-token', { tenant: setup.acme.id, user: READER, scopes: [] });
    handler = createTenantAIMcpHttpHandler({
      ai,
      tenant: setup.tenant,
      allowedOrigins: ['https://app.example.com'],
      authenticate: (req) => {
        const m = /^Bearer (.+)$/.exec(req.headers.authorization ?? '');
        return (m && tokens.get(m[1]!)) ?? null;
      },
    });
    http = createServer((req, res) => void handler.handle(req, res));
    await new Promise<void>((r) => http.listen(0, '127.0.0.1', r));
    url = new URL(`http://127.0.0.1:${(http.address() as AddressInfo).port}/mcp`);
  });
  afterAll(async () => {
    await handler.close();
    await new Promise((r) => http.close(r));
    await prisma.$disconnect();
  });

  const connect = async (token: string) => {
    const transport = new StreamableHTTPClientTransport(url, { requestInit: { headers: { authorization: `Bearer ${token}` } } });
    const client = new Client({ name: 'http-test', version: '1.0.0' });
    await client.connect(transport);
    return { client, transport };
  };
  const names = async (client: Client) =>
    (parseToolResult((await client.callTool({ name: 'query_data', arguments: { model: 'User', select: ['name'] } })) as ToolResult) as Extract<QueryResult, { mode: 'rows' }>).rows.map((r) => r['name']);
  const post = (headers: Record<string, string>, body: unknown) =>
    fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...headers }, body: JSON.stringify(body) });
  const initBody = { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'raw', version: '1' } } };

  it('the token decides the tenant; the tool list has no tenant parameter', async () => {
    const { client } = await connect('acme-token');
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name)).toEqual(['query_data']);
    expect(JSON.stringify(tools)).not.toMatch(/tenant/i);
    const acme = await names(client);
    expect(acme.sort()).toEqual(['Amit', 'Priya', 'Rahul', 'Sara']);
    const g = await connect('globex-token');
    expect((await names(g.client)).join(' ')).toMatch(/GLOBEX/);
    expect((await names(g.client)).every((n) => String(n).startsWith('GLOBEX_'))).toBe(true);
    await client.close();
    await g.client.close();
  });

  it('a client cannot pick a tenant through tool arguments', async () => {
    const { client } = await connect('acme-token');
    for (const args of [{ model: 'User', tenantId: setup.globex.id }, { model: 'User', filters: [{ field: 'tenantId', op: 'eq', value: setup.globex.id }] }]) {
      const res = (await client.callTool({ name: 'query_data', arguments: args })) as ToolResult;
      expect(res.isError).toBe(true);
      expect(res.content[0]!.text).toMatch(/INVALID_PLAN/);
    }
    const other = (await client.callTool({ name: 'run_sql', arguments: { sql: 'select 1' } })) as ToolResult;
    expect(other.isError).toBe(true);
    await client.close();
  });

  it('a session cannot switch tenants: reusing its id with another credential is refused', async () => {
    const { client, transport } = await connect('acme-token');
    const sid = transport.sessionId!;
    expect(sid).toBeTruthy();
    const hijack = await post({ authorization: 'Bearer globex-token', 'mcp-session-id': sid, 'mcp-protocol-version': '2025-06-18' }, { jsonrpc: '2.0', id: 9, method: 'tools/call', params: { name: 'query_data', arguments: { model: 'User' } } });
    expect(hijack.status).toBe(403);
    const anonymous = await post({ 'mcp-session-id': sid }, { jsonrpc: '2.0', id: 9, method: 'tools/list' });
    expect(anonymous.status).toBe(401);
    // the original session still works, still on acme
    expect((await names(client)).sort()).toEqual(['Amit', 'Priya', 'Rahul', 'Sara']);
    await client.close();
  });

  it('401 without a credential, 403 without the scope or from a foreign Origin, 404 for unknown sessions', async () => {
    expect((await post({}, initBody)).status).toBe(401);
    expect((await post({ authorization: 'Bearer wrong' }, initBody)).status).toBe(401);
    expect((await post({ authorization: 'Bearer noscope-token' }, initBody)).status).toBe(403);
    expect((await post({ authorization: 'Bearer acme-token', origin: 'https://evil.example' }, initBody)).status).toBe(403);
    expect((await post({ authorization: 'Bearer acme-token', 'mcp-session-id': 'made-up' }, initBody)).status).toBe(404);
    const ok = await post({ authorization: 'Bearer acme-token', origin: 'https://app.example.com' }, initBody);
    expect(ok.status).toBe(200);
  });

  it('with every tool on (knowledge, definitions, writes), no MCP tool schema has a tenant field', async () => {
    const knowledge = createTenantKnowledge({ tenant: setup.tenant, embed: async (t) => t.map(() => [1, 0]) });
    const full = createTenantAI({
      tenant: setup.tenant,
      models: backendModels,
      knowledge,
      definitions: { 'paid order': 'Order where status = "paid"' },
      writes: { allow: { Order: { update: ['status'] } } },
    });
    const client = await connectInMemory(full, setup.tenant, { tenant: setup.acme.id, user: READER });
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(['propose_change', 'query_data', 'search_knowledge']);
    expect(JSON.stringify(tools)).not.toMatch(/tenant/i);
    await client.close();
  });

  it('identity is fixed at creation and checked', async () => {
    expect(() => createTenantAIMcpServer({ ai, tenant: setup.tenant, identity: { tenant: '', user: READER } })).toThrow(/identity/);
    expect(() => createTenantAIMcpServer({ ai, tenant: setup.tenant, identity: { tenant: 'acme', user: { id: 'u', permission: 'root' as never } } })).toThrow(/identity/);
    expect(() => createTenantAIMcpHttpHandler({ ai, tenant: setup.tenant } as never)).toThrow(/authenticate/);
    const identity: McpIdentity = { tenant: setup.acme.id, user: { ...READER } };
    const client = await connectInMemory(ai, setup.tenant, identity);
    identity.tenant = setup.globex.id; // mutating the caller's object later changes nothing
    expect((await names(client)).sort()).toEqual(['Amit', 'Priya', 'Rahul', 'Sara']);
    await client.close();
  });
});
