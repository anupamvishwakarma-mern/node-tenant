// End-to-end: the REAL openai SDK talks to a simulated Chat Completions server (custom fetch).
// The simulated server turns each wire request back into the neutral format, asks the scripted
// test LLM, and answers in OpenAI's wire format. The whole Phase 1 security suite runs through it,
// on every available database.
import OpenAI from 'openai';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { LLMFunction, LLMMessage, LLMResponse, ToolDefinition } from '../index.js';
import { defineSuiteOnAllBackends } from './all-backends.js';
import { fromOpenAIResponse, openaiLLM, toOpenAIMessages, toOpenAITools } from '../openai/index.js';

type WireMsg = OpenAI.Chat.Completions.ChatCompletionMessageParam;

/** What a provider sees → neutral (test-only reverse conversion). */
function wireToNeutral(body: { messages: WireMsg[]; tools: OpenAI.Chat.Completions.ChatCompletionFunctionTool[] }) {
  const messages: LLMMessage[] = body.messages.map((m): LLMMessage => {
    if (m.role === 'system') return { role: 'system', content: String(m.content) };
    if (m.role === 'user') return { role: 'user', content: String(m.content) };
    if (m.role === 'tool') return { role: 'tool', toolCallId: m.tool_call_id, name: 'query_data', content: String(m.content) };
    const a = m as OpenAI.Chat.Completions.ChatCompletionAssistantMessageParam;
    return {
      role: 'assistant',
      content: String(a.content ?? ''),
      toolCalls: (a.tool_calls ?? []).map((c) => ({ id: c.id, name: (c as OpenAI.Chat.Completions.ChatCompletionMessageFunctionToolCall).function.name, arguments: (c as OpenAI.Chat.Completions.ChatCompletionMessageFunctionToolCall).function.arguments })),
    };
  });
  const tools: ToolDefinition[] = body.tools.map((t) => ({ name: t.function.name, description: t.function.description ?? '', parameters: t.function.parameters as Record<string, unknown> }));
  return { messages, tools };
}

function neutralToWire(res: LLMResponse): OpenAI.Chat.Completions.ChatCompletion {
  const calls = res.toolCalls ?? [];
  return {
    id: 'chatcmpl-test',
    object: 'chat.completion',
    created: 0,
    model: 'test-model',
    choices: [
      {
        index: 0,
        finish_reason: calls.length ? 'tool_calls' : 'stop',
        logprobs: null,
        message: {
          role: 'assistant',
          refusal: null,
          content: res.text ?? (calls.length ? null : ''),
          ...(calls.length
            ? { tool_calls: calls.map((c) => ({ id: c.id, type: 'function' as const, function: { name: c.name, arguments: typeof c.arguments === 'string' ? c.arguments : JSON.stringify(c.arguments) } })) }
            : {}),
        },
      },
    ],
  };
}

export function viaOpenAI(neutral: LLMFunction, onWire: (body: string) => void): LLMFunction {
  const fetch = async (_url: string | URL | Request, init?: RequestInit) => {
    const body = String(init?.body ?? '');
    onWire(body);
    const res = await neutral(wireToNeutral(JSON.parse(body)));
    return new Response(JSON.stringify(neutralToWire(res)), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  const client = new OpenAI({ apiKey: 'test-key-not-real', baseURL: 'http://openai.test/v1', fetch, maxRetries: 0 });
  return openaiLLM({ client, model: 'test-model' });
}

defineSuiteOnAllBackends({ describe, it, expect, beforeAll, afterAll }, { label: 'openai', wrapLLM: viaOpenAI });

describe('openai converters', () => {
  it('maps tools, messages and tool calls both ways', () => {
    const tools = toOpenAITools([{ name: 'query_data', description: 'd', parameters: { type: 'object' } }]);
    expect(tools).toEqual([{ type: 'function', function: { name: 'query_data', description: 'd', parameters: { type: 'object' } } }]);
    const msgs = toOpenAIMessages([
      { role: 'system', content: 's' },
      { role: 'user', content: 'q' },
      { role: 'assistant', content: '', toolCalls: [{ id: 'c1', name: 'query_data', arguments: { model: 'User' } }] },
      { role: 'tool', toolCallId: 'c1', name: 'query_data', content: '{"x":1}' },
    ]);
    expect(msgs[2]).toEqual({ role: 'assistant', content: null, tool_calls: [{ id: 'c1', type: 'function', function: { name: 'query_data', arguments: '{"model":"User"}' } }] });
    expect(msgs[3]).toEqual({ role: 'tool', tool_call_id: 'c1', content: '{"x":1}' });
    const back = fromOpenAIResponse(neutralToWire({ toolCalls: [{ id: 'c2', name: 'query_data', arguments: '{"model":"Order"}' }] }));
    expect(back.toolCalls).toEqual([{ id: 'c2', name: 'query_data', arguments: '{"model":"Order"}' }]);
  });

  it('refuses to start without client or model', () => {
    expect(() => openaiLLM({ client: undefined as never, model: 'x' })).toThrow(/needs an OpenAI client/);
  });
});
