/**
 * @node-tenant/ai/gemini — use Google Gemini as the `llm` of @node-tenant/ai.
 *
 *   import { GoogleGenAI } from '@google/genai';
 *   const llm = geminiLLM({ client: new GoogleGenAI({}), model: 'gemini-2.5-pro' });
 *   await ai.ask(question, { llm, user });
 *
 * Converts the neutral format to generateContent (functionCall / functionResponse parts) and
 * back. The model's own parts (including thought signatures) are kept in `raw` and sent back
 * UNCHANGED on the next round.
 *
 * This file imports NO provider SDK (not even its types): the wire shapes below are written
 * out by hand, and you pass in your own client. `scripts/check-ai-imports.mjs` enforces it.
 */

/** A generateContent part (the fields this converter reads or writes; others are replayed as they came). */
export interface GeminiPart {
  text?: string;
  thought?: boolean;
  thoughtSignature?: string;
  functionCall?: { id?: string; name?: string; args?: Record<string, unknown> };
  functionResponse?: { id?: string; name?: string; response?: Record<string, unknown> };
  [key: string]: unknown;
}

export interface GeminiContent {
  role?: string;
  parts?: GeminiPart[];
}

export interface GeminiFunctionDeclaration {
  name: string;
  description?: string;
  parametersJsonSchema?: unknown;
}

/** The parts of a generateContent response this converter reads. */
export interface GeminiResponse {
  candidates?: Array<{ content?: GeminiContent; finishReason?: string }>;
}

/** The request `geminiLLM` sends. */
export interface GeminiRequest {
  model: string;
  contents: GeminiContent[];
  config: Record<string, unknown>;
}

/** Any client with `models.generateContent` — e.g. `new GoogleGenAI({})` from `@google/genai`. */
export interface GeminiClientLike {
  models: { generateContent(params: never): PromiseLike<unknown> };
}

type Content = GeminiContent;
type Part = GeminiPart;
import type { LLMFunction, LLMMessage, LLMResponse, ToolDefinition } from '../index.js';

/** Prefix for call ids we make up when Gemini sends a functionCall without an id. Never sent back. */
const LOCAL_ID = 'gemini-local-';

export interface GeminiLLMOptions {
  /** Your client: `new GoogleGenAI({})` (reads GEMINI_API_KEY) or a Vertex AI client. */
  client: GeminiClientLike;
  /** Model name, e.g. `'gemini-2.5-pro'`. */
  model: string;
  /** Extra generation config (temperature, thinkingConfig, …). Cannot override tools or systemInstruction. */
  config?: Record<string, unknown>;
}

/** Neutral tool definitions → Gemini function declarations (JSON Schema passed as-is). */
export function toGeminiTools(tools: ToolDefinition[]): GeminiFunctionDeclaration[] {
  return tools.map((t) => ({ name: t.name, description: t.description, parametersJsonSchema: t.parameters }));
}

function parseArgs(args: unknown): Record<string, unknown> {
  if (typeof args === 'string') {
    try {
      return JSON.parse(args) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  return (args as Record<string, unknown>) ?? {};
}

/** Neutral messages → `{ systemInstruction, contents }`. Consecutive tool results go into ONE user turn. */
export function toGeminiContents(messages: LLMMessage[]): { systemInstruction: string; contents: Content[] } {
  const system: string[] = [];
  const contents: Content[] = [];
  for (const m of messages) {
    switch (m.role) {
      case 'system':
        system.push(m.content);
        break;
      case 'user':
        contents.push({ role: 'user', parts: [{ text: m.content }] });
        break;
      case 'assistant': {
        if (Array.isArray(m.raw)) {
          contents.push({ role: 'model', parts: m.raw as Part[] });
          break;
        }
        const parts: Part[] = [];
        if (m.content) parts.push({ text: m.content });
        for (const c of m.toolCalls ?? []) {
          parts.push({ functionCall: { ...(c.id.startsWith(LOCAL_ID) ? {} : { id: c.id }), name: c.name, args: parseArgs(c.arguments) } });
        }
        contents.push({ role: 'model', parts: parts.length ? parts : [{ text: '' }] });
        break;
      }
      case 'tool': {
        let response: Record<string, unknown>;
        try {
          const parsed = JSON.parse(m.content) as unknown;
          response = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : { result: parsed };
        } catch {
          response = { result: m.content };
        }
        const part: Part = { functionResponse: { ...(m.toolCallId.startsWith(LOCAL_ID) ? {} : { id: m.toolCallId }), name: m.name, response } };
        const last = contents[contents.length - 1];
        if (last && last.role === 'user' && last.parts?.every((p) => p.functionResponse)) last.parts.push(part);
        else contents.push({ role: 'user', parts: [part] });
        break;
      }
    }
  }
  return { systemInstruction: system.join('\n\n'), contents };
}

/** generateContent response → neutral response (parts kept in `raw`). */
export function fromGeminiResponse(response: GeminiResponse): LLMResponse {
  const parts = response.candidates?.[0]?.content?.parts ?? [];
  const text = parts
    .filter((p) => typeof p.text === 'string' && !p.thought)
    .map((p) => p.text)
    .join('');
  const toolCalls = parts
    .filter((p) => p.functionCall?.name)
    .map((p, i) => ({ id: p.functionCall!.id ?? `${LOCAL_ID}${i}`, name: p.functionCall!.name!, arguments: p.functionCall!.args ?? {} }));
  if (!parts.length) {
    const reason = response.candidates?.[0]?.finishReason;
    return { text: reason && reason !== 'STOP' ? `The AI model stopped without an answer (${reason}).` : '' };
  }
  return toolCalls.length ? { text, toolCalls, raw: parts } : { text, raw: parts };
}

/** A ready `llm` function for `ai.ask()`. */
export function geminiLLM(options: GeminiLLMOptions): LLMFunction {
  if (!options?.client || typeof options.model !== 'string' || !options.model) {
    throw new Error('[tenant-ai/gemini] geminiLLM({ client, model }) needs a GoogleGenAI client and a model name.');
  }
  return async ({ messages, tools }) => {
    const { systemInstruction, contents } = toGeminiContents(messages);
    const params: GeminiRequest = {
      model: options.model,
      contents,
      config: {
        ...options.config,
        ...(systemInstruction ? { systemInstruction } : {}),
        tools: [{ functionDeclarations: toGeminiTools(tools) }],
      },
    };
    return fromGeminiResponse((await options.client.models.generateContent(params as never)) as GeminiResponse);
  };
}
