/**
 * @node-tenant/ai/openai — use OpenAI (or any OpenAI-compatible server: Ollama, vLLM,
 * LM Studio, Azure OpenAI) as the `llm` of @node-tenant/ai.
 *
 *   const llm = openaiLLM({ client: new OpenAI(), model: 'gpt-5' });
 *   await ai.ask(question, { llm, user });
 *
 * Converts the neutral format to the Chat Completions API and back. It adds nothing to the
 * tool list and never sees your database: it only carries what the gateway hands it.
 *
 * This file imports NO provider SDK (not even its types): the wire shapes below are written
 * out by hand, and you pass in your own client. `scripts/check-ai-imports.mjs` enforces it.
 */
import type { LLMFunction, LLMMessage, LLMResponse, ToolDefinition } from '../index.js';

/** A Chat Completions function tool. */
export interface OpenAIChatTool {
  type: 'function';
  function: { name: string; description?: string; parameters?: Record<string, unknown> };
}

/** A Chat Completions request message (the subset this converter produces). */
export type OpenAIChatMessage =
  | { role: 'system'; content: string }
  | { role: 'user'; content: string }
  | {
      role: 'assistant';
      content: string | null;
      tool_calls?: Array<{ id: string; type: 'function'; function: { name: string; arguments: string } }>;
    }
  | { role: 'tool'; tool_call_id: string; content: string };

/** The parts of a Chat Completions response this converter reads. */
export interface OpenAIChatCompletion {
  choices: Array<{
    message?: {
      content?: string | null;
      refusal?: string | null;
      tool_calls?: Array<{ id: string; type: string; function?: { name: string; arguments: string } }> | null;
    } | null;
  }>;
}

/** The request `openaiLLM` sends: model, messages, tools, plus your `request` fields. */
export interface OpenAIChatRequest {
  model: string;
  messages: OpenAIChatMessage[];
  tools: OpenAIChatTool[];
  tool_choice: 'auto';
  [extra: string]: unknown;
}

/** Any client with `chat.completions.create` — e.g. `new OpenAI()` from the `openai` package. */
export interface OpenAIClientLike {
  chat: { completions: { create(body: never): PromiseLike<unknown> } };
}

type ChatTool = OpenAIChatTool;
type ChatMessage = OpenAIChatMessage;
type Completion = OpenAIChatCompletion;

export interface OpenAILLMOptions {
  /** Your OpenAI client: `new OpenAI()` (reads OPENAI_API_KEY) or `new OpenAI({ baseURL })` for a local server. */
  client: OpenAIClientLike;
  /** Model name, e.g. the one your account or local server offers. */
  model: string;
  /** Extra request fields (temperature, reasoning_effort, …). Cannot override model, messages or tools. */
  request?: Record<string, unknown>;
}

/** Neutral tool definitions → Chat Completions function tools. */
export function toOpenAITools(tools: ToolDefinition[]): ChatTool[] {
  return tools.map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.parameters } }));
}

/** Neutral messages → Chat Completions messages. */
export function toOpenAIMessages(messages: LLMMessage[]): ChatMessage[] {
  return messages.map((m): ChatMessage => {
    switch (m.role) {
      case 'system':
        return { role: 'system', content: m.content };
      case 'user':
        return { role: 'user', content: m.content };
      case 'assistant':
        return m.toolCalls?.length
          ? {
              role: 'assistant',
              content: m.content || null,
              tool_calls: m.toolCalls.map((c) => ({
                id: c.id,
                type: 'function',
                function: { name: c.name, arguments: typeof c.arguments === 'string' ? c.arguments : JSON.stringify(c.arguments ?? {}) },
              })),
            }
          : { role: 'assistant', content: m.content };
      case 'tool':
        return { role: 'tool', tool_call_id: m.toolCallId, content: m.content };
    }
  });
}

/** Chat Completions response → neutral response. Tool arguments stay a JSON string (the gateway parses and validates it). */
export function fromOpenAIResponse(completion: Completion): LLMResponse {
  const msg = completion.choices[0]?.message;
  if (!msg) return { text: '' };
  const calls = (msg.tool_calls ?? []).filter((c) => c.type === 'function' && c.function);
  if (calls.length) {
    return {
      text: msg.content ?? '',
      toolCalls: calls.map((c) => ({ id: c.id, name: c.function!.name, arguments: c.function!.arguments })),
    };
  }
  if (msg.refusal) return { text: msg.refusal };
  return { text: msg.content ?? '' };
}

/** A ready `llm` function for `ai.ask()`. */
export function openaiLLM(options: OpenAILLMOptions): LLMFunction {
  if (!options?.client || typeof options.model !== 'string' || !options.model) {
    throw new Error('[tenant-ai/openai] openaiLLM({ client, model }) needs an OpenAI client and a model name.');
  }
  return async ({ messages, tools }) => {
    const body: OpenAIChatRequest = {
      ...options.request,
      model: options.model,
      messages: toOpenAIMessages(messages),
      tools: toOpenAITools(tools),
      tool_choice: 'auto',
    };
    const completion = (await options.client.chat.completions.create(body as never)) as Completion;
    return fromOpenAIResponse(completion);
  };
}
