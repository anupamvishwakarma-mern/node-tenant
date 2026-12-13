/**
 * @node-tenant/ai/mcp — expose a tenant-ai gateway as an MCP server.
 *
 * Security model (OWASP MCP Security Cheat Sheet + MCP security best practices):
 * - Every session is bound to ONE tenant and ONE user when it connects. The client can't pick
 *   or change the tenant: there is no tenant argument, and a session id used with another
 *   identity is refused (403).
 * - Every HTTP request is authenticated by YOUR `authenticate(req)`. It must derive the tenant
 *   from the credential on the server side, never from a header or argument the client chooses.
 * - No token passthrough: the caller's credential is never forwarded anywhere.
 * - Least privilege: read-only tools only (`query_data`, and `search_knowledge` when the gateway
 *   has knowledge; `propose_change` only PROPOSES — approval happens in your app, never over MCP),
 *   a required scope (default
 *   `tenant-ai:read`), Origin checks against DNS rebinding, body size limit, idle-session expiry,
 *   sessions per user capped. All gateway checks (validation, limits, permissions, audit) still run.
 */
import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { CallToolRequestSchema, isInitializeRequest, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import {
  formatKnowledgeResult,
  formatProposalResult,
  formatQueryResult,
  KNOWLEDGE_TOOL_NAME,
  PROPOSE_TOOL_NAME,
  QUERY_TOOL_NAME, type AIUser, type TenantAI } from '../index.js';

/** Who a session acts as. Decided by your server, once, at connect time. */
export interface McpIdentity {
  /** Tenant id or slug — from YOUR credential lookup, never from client input. */
  tenant: string;
  user: AIUser;
  /** Scopes granted to the credential. */
  scopes?: string[];
}

/** The part of `createTenant()`'s result the MCP server uses. */
export interface McpTenantLike {
  runAsTenant<T>(tenantIdOrSlug: string, fn: () => Promise<T>): Promise<T>;
}

export interface TenantAIMcpServerOptions {
  ai: TenantAI;
  tenant: McpTenantLike;
  identity: McpIdentity;
  /** Server name shown to clients. Default 'tenant-ai'. */
  name?: string;
  version?: string;
}

const PERMISSIONS = ['read', 'write', 'admin', 'owner'];

function assertIdentity(identity: McpIdentity | null | undefined): asserts identity is McpIdentity {
  if (
    !identity ||
    typeof identity.tenant !== 'string' ||
    !identity.tenant ||
    !identity.user ||
    typeof identity.user.id !== 'string' ||
    !identity.user.id ||
    !PERMISSIONS.includes(identity.user.permission)
  ) {
    throw new Error('[tenant-ai/mcp] identity must be { tenant, user: { id, permission } }.');
  }
}

/** TenantAIError from any copy of tenant-ai (duck typed: no instanceof across bundles). */
function aiErrorOf(err: unknown): { code: string; message: string } | null {
  const e = err as { name?: unknown; code?: unknown; message?: unknown } | null;
  if (e && e.name === 'TenantAIError' && typeof e.code === 'string' && typeof e.message === 'string') {
    return { code: e.code, message: e.message.replace('[tenant-ai] ', '') };
  }
  return null;
}

/**
 * An MCP server bound to one identity. Use it with stdio (one process per user) or an
 * in-process transport. For HTTP use `createTenantAIMcpHttpHandler`.
 */
export function createTenantAIMcpServer(options: TenantAIMcpServerOptions): Server {
  const { ai, tenant } = options;
  const identity: McpIdentity = structuredClone(options.identity);
  assertIdentity(identity);
  Object.freeze(identity.user);
  Object.freeze(identity);

  const server = new Server({ name: options.name ?? 'tenant-ai', version: options.version ?? '0.1.0' }, { capabilities: { tools: {} } });
  const tools = ai.tools().map((t) => ({ name: t.name, description: t.description, inputSchema: t.parameters as { type: 'object' } }));

  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools }));
  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const name = request.params.name;
    if (!tools.some((t) => t.name === name)) {
      const list = tools.map((t) => t.name).join(', ');
      return { isError: true, content: [{ type: 'text', text: JSON.stringify({ error: { code: 'UNKNOWN_TOOL', message: `Tools: ${list}.` } }) }] };
    }
    const args = request.params.arguments ?? {};
    try {
      // The tenant and user come from the session binding — never from the request.
      const text = await tenant.runAsTenant(identity.tenant, async () => {
        if (name === QUERY_TOOL_NAME) return formatQueryResult(await ai.query(args, { user: identity.user }));
        if (name === PROPOSE_TOOL_NAME) return formatProposalResult(await ai.propose(args, { user: identity.user }));
        if (name !== KNOWLEDGE_TOOL_NAME) throw new Error('unreachable');
        const extra = Object.keys(args).filter((k) => k !== 'query' && k !== 'limit');
        if (extra.length) return JSON.stringify({ error: { code: 'INVALID_PLAN', message: 'search_knowledge takes { query, limit }.' } });
        const limit = typeof args['limit'] === 'number' ? args['limit'] : undefined;
        return formatKnowledgeResult(await ai.search(args['query'], { user: identity.user, limit }));
      });
      if (text.startsWith('{"error"')) return { isError: true, content: [{ type: 'text', text }] };
      return { content: [{ type: 'text', text }] };
    } catch (err) {
      const e = aiErrorOf(err) ?? { code: 'EXECUTION_FAILED', message: 'The query failed.' };
      return { isError: true, content: [{ type: 'text', text: JSON.stringify({ error: e }) }] };
    }
  });
  return server;
}

export interface TenantAIMcpHttpOptions {
  ai: TenantAI;
  tenant: McpTenantLike;
  /**
   * Authenticate EVERY request (e.g. look up a bearer token or API key in your database) and
   * return the identity it belongs to, or null (→ 401). Throwing also gives 401.
   */
  authenticate(req: IncomingMessage): Promise<McpIdentity | null> | McpIdentity | null;
  /** Scope the credential must have. Default 'tenant-ai:read'. `null` = no scope check. */
  requiredScope?: string | null;
  /** Browser origins allowed to call (DNS-rebinding protection). Requests with another Origin get 403. Default: none. */
  allowedOrigins?: string[];
  /** Close sessions idle longer than this. Default 15 minutes. */
  sessionIdleMs?: number;
  /** Max open sessions per (tenant, user). Default 10. */
  maxSessionsPerUser?: number;
  /** Max request body. Default 1 MB. */
  maxBodyBytes?: number;
  name?: string;
  version?: string;
}

export interface TenantAIMcpHttpHandler {
  /** Plug into `http.createServer(handler.handle)` or an Express route: `app.all('/mcp', handler.handle)`. */
  handle(req: IncomingMessage, res: ServerResponse): Promise<void>;
  /** Number of open sessions. */
  sessionCount(): number;
  /** Close every session. */
  close(): Promise<void>;
}

interface Session {
  transport: StreamableHTTPServerTransport;
  server: Server;
  fingerprint: string;
  lastSeen: number;
}

function send(res: ServerResponse, status: number, message: string, headers: Record<string, string> = {}): void {
  if (res.headersSent) return;
  res.writeHead(status, { 'content-type': 'application/json', ...headers });
  res.end(JSON.stringify({ jsonrpc: '2.0', error: { code: -32000, message }, id: null }));
}

async function readBody(req: IncomingMessage, max: number): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > max) throw Object.assign(new Error('too large'), { status: 413 });
    chunks.push(chunk as Buffer);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  if (!text) return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw Object.assign(new Error('bad json'), { status: 400 });
  }
}

/** Streamable HTTP MCP endpoint. Each session is bound to the identity that opened it. */
export function createTenantAIMcpHttpHandler(options: TenantAIMcpHttpOptions): TenantAIMcpHttpHandler {
  if (typeof options?.authenticate !== 'function') {
    throw new Error('[tenant-ai/mcp] authenticate(req) is required: every request must be authenticated.');
  }
  const requiredScope = options.requiredScope === undefined ? 'tenant-ai:read' : options.requiredScope;
  const allowedOrigins = new Set(options.allowedOrigins ?? []);
  const idleMs = options.sessionIdleMs ?? 15 * 60_000;
  const maxPerUser = options.maxSessionsPerUser ?? 10;
  const maxBody = options.maxBodyBytes ?? 1_000_000;
  const sessions = new Map<string, Session>();

  const closeSession = async (id: string) => {
    const s = sessions.get(id);
    if (!s) return;
    sessions.delete(id);
    await s.server.close().catch(() => undefined);
  };
  const sweep = setInterval(() => {
    const now = Date.now();
    for (const [id, s] of sessions) if (now - s.lastSeen > idleMs) void closeSession(id);
  }, Math.min(idleMs, 60_000));
  sweep.unref();

  const handle = async (req: IncomingMessage, res: ServerResponse) => {
    try {
      const origin = req.headers.origin;
      if (origin && !allowedOrigins.has(origin)) return send(res, 403, 'Origin not allowed.');

      let identity: McpIdentity | null;
      try {
        identity = await options.authenticate(req);
        if (identity) assertIdentity(identity);
      } catch {
        identity = null;
      }
      if (!identity) return send(res, 401, 'Authentication required.', { 'www-authenticate': 'Bearer' });
      if (requiredScope && !(identity.scopes ?? []).includes(requiredScope)) {
        return send(res, 403, `Missing scope '${requiredScope}'.`, { 'www-authenticate': `Bearer error="insufficient_scope", scope="${requiredScope}"` });
      }
      const fingerprint = JSON.stringify([identity.tenant, identity.user.id, identity.user.permission]);

      const body = req.method === 'POST' ? await readBody(req, maxBody) : undefined;
      const sid = req.headers['mcp-session-id'];
      const sessionId = Array.isArray(sid) ? sid[0] : sid;

      if (sessionId) {
        const s = sessions.get(sessionId);
        if (!s) return send(res, 404, 'Session not found.');
        // A session never changes identity: another tenant/user can't use (or hijack) it.
        if (s.fingerprint !== fingerprint) return send(res, 403, 'This session belongs to another identity.');
        s.lastSeen = Date.now();
        await s.transport.handleRequest(req, res, body);
        if (req.method === 'DELETE') await closeSession(sessionId);
        return;
      }

      if (req.method !== 'POST' || !isInitializeRequest(body)) return send(res, 400, 'Start a session with an initialize request.');
      const open = [...sessions.values()].filter((s) => s.fingerprint === fingerprint).length;
      if (open >= maxPerUser) return send(res, 429, 'Too many open sessions for this user.');

      const server = createTenantAIMcpServer({ ai: options.ai, tenant: options.tenant, identity, name: options.name, version: options.version });
      const transport: StreamableHTTPServerTransport = new StreamableHTTPServerTransport({
        sessionIdGenerator: () => randomUUID(),
        onsessioninitialized: (id) => {
          sessions.set(id, { transport, server, fingerprint, lastSeen: Date.now() });
        },
      });
      transport.onclose = () => {
        if (transport.sessionId) sessions.delete(transport.sessionId);
      };
      await server.connect(transport);
      await transport.handleRequest(req, res, body);
    } catch (err) {
      const status = (err as { status?: number }).status;
      send(res, status ?? 500, status === 413 ? 'Request too large.' : status === 400 ? 'Invalid JSON.' : 'Internal error.');
    }
  };

  return {
    handle,
    sessionCount: () => sessions.size,
    async close() {
      clearInterval(sweep);
      await Promise.all([...sessions.keys()].map(closeSession));
    },
  };
}
