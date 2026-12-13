// End-to-end: the REAL @anthropic-ai/sdk talks to a simulated Messages API (custom fetch).
// Every simulated response also carries a thinking block (as Claude Opus 5.5 returns); the test
// server REJECTS a follow-up request whose assistant turn lost or changed it — proving `raw` replay.
import Anthropic from '@anthropic-ai/sdk';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { LLMFunction, LLMMessage, LLMResponse } from '../index.js';
import { defineSuiteOnAllBackends } from './all-backends.js';
import { anthropicLLM, fromAnthropicResponse, toAnthropicMessages } from '../anthropic/index.js';

interface WireBody {
  model: string;
  system?: string;
  messages: Anthropic.MessageParam[];
  tools: Anthropic.Tool[];
  max_tokens: number;
}

function wireToNeutral(body: WireBody) {
  const messages: LLMMessage[] = [];
  if (body.system) messages.push({ role: 'system', content: body.system });
  for (const m of body.messages) {
    if (typeof m.content === 'string') {
      messages.push(m.role === 'user' ? { role: 'user', content: m.content } : { role: 'assistant', content: m.content });
      continue;
    }
    if (m.role === 'user') {
      for (const b of m.content) {
        if (b.type === 'tool_result') messages.push({ role: 'tool', toolCallId: b.tool_use_id, name: 'query_data', content: String(b.content) });
        else if (b.type === 'text') messages.push({ role: 'user', content: b.text });
      }
    } else {
      const text = m.content.filter((b) => b.type === 'text').map((b) => (b as Anthropic.TextBlockParam).text).join('');
      const toolCalls = m.content.filter((b) => b.type === 'tool_use').map((b) => b as Anthropic.ToolUseBlockParam).map((b) => ({ id: b.id, name: b.name, arguments: b.input }));
      messages.push({ role: 'assistant', content: text, toolCalls });
    }
  }
  return { messages, tools: body.tools.map((t) => ({ name: t.name, description: t.description ?? '', parameters: t.input_schema as Record<string, unknown> })) };
}

let turn = 0;
function neutralToWire(res: LLMResponse, model: string): Anthropic.Message {
  const sig = `sig-${++turn}`;
  const content: Anthropic.ContentBlock[] = [{ type: 'thinking', thinking: '', signature: sig } as Anthropic.ContentBlock];
  if (res.text) content.push({ type: 'text', text: res.text, citations: null } as Anthropic.ContentBlock);
  for (const c of res.toolCalls ?? []) {
    content.push({ type: 'tool_use', id: c.id, name: c.name, input: typeof c.arguments === 'string' ? JSON.parse(c.arguments) : c.arguments } as Anthropic.ContentBlock);
  }
  return {
    id: `msg_${turn}`,
    type: 'message',
    role: 'assistant',
    model,
    content,
    stop_reason: res.toolCalls?.length ? 'tool_use' : 'end_turn',
    stop_sequence: null,
    usage: { input_tokens: 1, output_tokens: 1 },
  } as unknown as Anthropic.Message;
}

export function viaAnthropic(neutral: LLMFunction, onWire: (body: string) => void): LLMFunction {
  const issued = new Map<string, string>(); // tool_use id -> thinking signature issued with it
  const fetch = async (_url: string | URL | Request, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)) as WireBody;
    onWire(String(init?.body));
    // Preserved-thinking check: every assistant turn we produced must come back unchanged.
    for (const m of body.messages) {
      if (m.role !== 'assistant' || typeof m.content === 'string') continue;
      const first = m.content[0] as { type: string; signature?: string };
      for (const b of m.content) {
        if (b.type === 'tool_use' && issued.has(b.id) && (first.type !== 'thinking' || first.signature !== issued.get(b.id))) {
          return new Response(JSON.stringify({ type: 'error', error: { type: 'invalid_request_error', message: 'thinking block changed' } }), { status: 400, headers: { 'content-type': 'application/json' } });
        }
      }
    }
    // One user message per batch of tool results (the API's rule for parallel tool use).
    for (let i = 1; i < body.messages.length; i++) {
      const a = body.messages[i - 1]!;
      const b = body.messages[i]!;
      if (a.role === 'user' && b.role === 'user' && Array.isArray(a.content) && Array.isArray(b.content)) throw new Error('tool results split across messages');
    }
    const res = await neutral(wireToNeutral(body));
    const wire = neutralToWire(res, body.model);
    const sig = (wire.content[0] as { signature: string }).signature;
    for (const b of wire.content) if (b.type === 'tool_use') issued.set(b.id, sig);
    return new Response(JSON.stringify(wire), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  const client = new Anthropic({ apiKey: 'test-key-not-real', baseURL: 'http://anthropic.test', fetch, maxRetries: 0 });
  return anthropicLLM({ client, model: 'claude-opus-5-5' });
}

defineSuiteOnAllBackends({ describe, it, expect, beforeAll, afterAll }, { label: 'anthropic', wrapLLM: viaAnthropic });

describe('anthropic converters', () => {
  it('system goes top-level; consecutive tool results share ONE user message; raw is replayed unchanged', () => {
    const raw = [{ type: 'thinking', thinking: '', signature: 'abc' }, { type: 'tool_use', id: 't1', name: 'query_data', input: {} }];
    const { system, messages } = toAnthropicMessages([
      { role: 'system', content: 'rules' },
      { role: 'user', content: 'q' },
      { role: 'assistant', content: '', toolCalls: [{ id: 't1', name: 'query_data', arguments: {} }], raw },
      { role: 'tool', toolCallId: 't1', name: 'query_data', content: '{"ok":1}' },
      { role: 'tool', toolCallId: 't2', name: 'query_data', content: '{"error":"bad"}' },
    ]);
    expect(system).toBe('rules');
    expect(messages[1]).toEqual({ role: 'assistant', content: raw });
    expect(messages[2]).toEqual({
      role: 'user',
      content: [
        { type: 'tool_result', tool_use_id: 't1', content: '{"ok":1}' },
        { type: 'tool_result', tool_use_id: 't2', content: '{"error":"bad"}', is_error: true },
      ],
    });
  });

  it('a refusal becomes a plain answer, never a tool call', () => {
    expect(fromAnthropicResponse({ stop_reason: 'refusal', content: [] })).toEqual({ text: 'The AI model declined to answer this request.' });
  });
});
