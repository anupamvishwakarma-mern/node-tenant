/**
 * @node-tenant/ai/anthropic — use Claude as the `llm` of @node-tenant/ai.
 *
 *   import Anthropic from '@anthropic-ai/sdk';
 *   const llm = anthropicLLM({ client: new Anthropic(), model: 'claude-opus-5-5' });
 *   await ai.ask(question, { llm, user });
 *
 * Converts the neutral format to the Messages API (tool_use / tool_result blocks) and back.
 * The assistant's content blocks (including thinking blocks) are kept in `raw` and sent back
 * UNCHANGED on the next round, as the API requires.
 *
 * This file imports NO provider SDK (not even its types): the wire shapes below are written
 * out by hand, and you pass in your own client. `scripts/check-ai-imports.mjs` enforces it.
 */
import type { LLMFunction, LLMMessage, LLMResponse, ToolDefinition } from '../index.js';

/** A Messages API tool. */
export interface AnthropicTool {
  name: string;
  description?: string;
  input_schema: Record<string, unknown>;
}

/** A content block. Blocks this converter does not build (thinking, …) are replayed as they came. */
export type AnthropicContentBlock =
  | { type: 'text'; text: string }
  | { type: 'tool_use'; id: string; name: string; input: unknown }
  | AnthropicToolResultBlock
  | { type: string; [key: string]: unknown };

export interface AnthropicToolResultBlock {
  type: 'tool_result';
  tool_use_id: string;
  content: string;
  is_error?: boolean;
}

export interface AnthropicMessageParam {
  role: 'user' | 'assistant';
  content: string | AnthropicContentBlock[];
}

/** The parts of a Messages API response this converter reads. */
export interface AnthropicMessage {
  content: AnthropicContentBlock[];
  stop_reason?: string | null;
}

/** Any client with `messages.create` (and `beta.messages.create` for `betas`) — e.g. `new Anthropic()`. */
export interface AnthropicClientLike {
  messages: { create(body: never): PromiseLike<unknown> };
  beta?: { messages: { create(body: never): PromiseLike<unknown> } };
}

type TextBlock = { type: 'text'; text: string };
type ToolUseBlock = { type: 'tool_use'; id: string; name: string; input: unknown };

export interface AnthropicLLMOptions {
  /** Your client: `new Anthropic()` (reads ANTHROPIC_API_KEY or an `ant auth login` profile). */
  client: AnthropicClientLike;
  /** Model id, e.g. `'claude-opus-5-5'`. */
  model: string;
  /** Default 16000. */
  maxTokens?: number;
  /** Extra request fields, e.g. `{ output_config: { effort: 'low' } }`. Cannot override model, messages, system or tools. */
  request?: Record<string, unknown>;
  /**
   * Send through the beta Messages endpoint with these beta flags, e.g.
   * `['server-side-fallback-2026-07-01']` together with `request: { fallbacks: 'default' }`.
   */
  betas?: string[];
}

/** Neutral tool definitions → Messages API tools. */
export function toAnthropicTools(tools: ToolDefinition[]): AnthropicTool[] {
  return tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.parameters as Record<string, unknown> }));
}

function parseArgs(args: unknown): unknown {
  if (typeof args !== 'string') return args ?? {};
  try {
    return JSON.parse(args) as unknown;
  } catch {
    return {};
  }
}

/** Neutral messages → `{ system, messages }`. Consecutive tool results go into ONE user message. */
export function toAnthropicMessages(messages: LLMMessage[]): { system: string; messages: AnthropicMessageParam[] } {
  const system: string[] = [];
  const out: AnthropicMessageParam[] = [];
  for (const m of messages) {
    switch (m.role) {
      case 'system':
        system.push(m.content);
        break;
      case 'user':
        out.push({ role: 'user', content: m.content });
        break;
      case 'assistant': {
        if (Array.isArray(m.raw)) {
          // Replay the model's own blocks unchanged (thinking blocks must not be edited or dropped).
          out.push({ role: 'assistant', content: m.raw as AnthropicContentBlock[] });
          break;
        }
        const blocks: AnthropicContentBlock[] = [];
        if (m.content) blocks.push({ type: 'text', text: m.content });
        for (const c of m.toolCalls ?? []) blocks.push({ type: 'tool_use', id: c.id, name: c.name, input: parseArgs(c.arguments) });
        out.push({ role: 'assistant', content: blocks.length ? blocks : m.content });
        break;
      }
      case 'tool': {
        const result: AnthropicToolResultBlock = { type: 'tool_result', tool_use_id: m.toolCallId, content: m.content };
        if (/^\{"error":/.test(m.content)) result.is_error = true;
        const last = out[out.length - 1];
        if (last && last.role === 'user' && Array.isArray(last.content) && last.content.every((b) => b.type === 'tool_result')) {
          (last.content as AnthropicToolResultBlock[]).push(result);
        } else {
          out.push({ role: 'user', content: [result] });
        }
        break;
      }
    }
  }
  return { system: system.join('\n\n'), messages: out };
}

/** Messages API response → neutral response (content blocks kept in `raw`). */
export function fromAnthropicResponse(message: AnthropicMessage): LLMResponse {
  if (message.stop_reason === 'refusal') {
    return { text: 'The AI model declined to answer this request.' };
  }
  const text = message.content
    .filter((b): b is TextBlock => b.type === 'text')
    .map((b) => b.text)
    .join('');
  const toolCalls = message.content
    .filter((b): b is ToolUseBlock => b.type === 'tool_use')
    .map((b) => ({ id: b.id, name: b.name, arguments: b.input }));
  return toolCalls.length ? { text, toolCalls, raw: message.content } : { text, raw: message.content };
}

/** A ready `llm` function for `ai.ask()`. */
export function anthropicLLM(options: AnthropicLLMOptions): LLMFunction {
  if (!options?.client || typeof options.model !== 'string' || !options.model) {
    throw new Error("[tenant-ai/anthropic] anthropicLLM({ client, model }) needs an Anthropic client and a model id, e.g. 'claude-opus-5-5'.");
  }
  return async ({ messages, tools }) => {
    const { system, messages: msgs } = toAnthropicMessages(messages);
    const params = {
      ...options.request,
      model: options.model,
      max_tokens: options.maxTokens ?? 16000,
      ...(system ? { system } : {}),
      messages: msgs,
      tools: toAnthropicTools(tools),
    };
    if (options.betas?.length) {
      if (!options.client.beta) throw new Error('[tenant-ai/anthropic] betas needs a full Anthropic client.');
      const res = await options.client.beta.messages.create({ ...params, betas: options.betas } as never);
      return fromAnthropicResponse(res as AnthropicMessage);
    }
    return fromAnthropicResponse((await options.client.messages.create(params as never)) as AnthropicMessage);
  };
}
