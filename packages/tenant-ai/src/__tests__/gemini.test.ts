// End-to-end: the REAL @google/genai SDK talks to a simulated generateContent endpoint (custom fetch).
// Like Gemini, the simulated server sends functionCalls WITHOUT ids and with thought signatures,
// and rejects a follow-up whose model turn lost a signature — proving `raw` replay.
import { GoogleGenAI, type Content, type GenerateContentResponse, type Part } from '@google/genai';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { LLMFunction, LLMMessage, LLMResponse } from '../index.js';
import { defineSuiteOnAllBackends } from './all-backends.js';
import { fromGeminiResponse, geminiLLM, toGeminiContents } from '../gemini/index.js';

interface WireBody {
  contents: Content[];
  systemInstruction?: Content | string;
  tools?: Array<{ functionDeclarations?: Array<{ name: string; description?: string; parametersJsonSchema?: unknown }> }>;
}

function wireToNeutral(body: WireBody) {
  const messages: LLMMessage[] = [];
  const sys = typeof body.systemInstruction === 'string' ? body.systemInstruction : body.systemInstruction?.parts?.map((p) => p.text).join('');
  if (sys) messages.push({ role: 'system', content: sys });
  let n = 0;
  const pendingIds: string[] = [];
  for (const c of body.contents) {
    const parts = c.parts ?? [];
    if (c.role === 'model') {
      const toolCalls = parts.filter((p) => p.functionCall).map((p) => {
        const id = `g${n++}`;
        pendingIds.push(id);
        return { id, name: p.functionCall!.name!, arguments: p.functionCall!.args ?? {} };
      });
      messages.push({ role: 'assistant', content: parts.filter((p) => p.text).map((p) => p.text).join(''), toolCalls });
    } else {
      for (const p of parts) {
        if (p.functionResponse) messages.push({ role: 'tool', toolCallId: pendingIds.shift() ?? 'x', name: p.functionResponse.name!, content: JSON.stringify(p.functionResponse.response) });
        else if (p.text !== undefined) messages.push({ role: 'user', content: p.text });
      }
    }
  }
  const decls = body.tools?.[0]?.functionDeclarations ?? [];
  return { messages, tools: decls.map((d) => ({ name: d.name, description: d.description ?? '', parameters: d.parametersJsonSchema as Record<string, unknown> })) };
}

let turn = 0;
function neutralToWire(res: LLMResponse): GenerateContentResponse {
  const parts: Part[] = [];
  if (res.text) parts.push({ text: res.text });
  for (const c of res.toolCalls ?? []) {
    // No id (Gemini API often omits it) + a thought signature to replay.
    parts.push({ functionCall: { name: c.name, args: typeof c.arguments === 'string' ? JSON.parse(c.arguments) : (c.arguments as Record<string, unknown>) }, thoughtSignature: `sig-${++turn}` });
  }
  if (!parts.length) parts.push({ text: '' });
  return { candidates: [{ content: { role: 'model', parts }, finishReason: 'STOP' }] } as GenerateContentResponse;
}

export function viaGemini(neutral: LLMFunction, onWire: (body: string) => void): LLMFunction {
  const issued = new Set<string>();
  const fetch = async (_url: string | URL | Request, init?: RequestInit) => {
    onWire(String(init?.body));
    const body = JSON.parse(String(init?.body)) as WireBody;
    for (const c of body.contents) {
      if (c.role !== 'model') continue;
      for (const p of c.parts ?? []) {
        if (p.functionCall && issued.size && !(p.thoughtSignature && issued.has(p.thoughtSignature))) {
          return new Response(JSON.stringify({ error: { code: 400, message: 'missing thought signature', status: 'INVALID_ARGUMENT' } }), { status: 400, headers: { 'content-type': 'application/json' } });
        }
      }
    }
    const wire = neutralToWire(await neutral(wireToNeutral(body)));
    for (const p of wire.candidates![0]!.content!.parts!) if (p.thoughtSignature) issued.add(p.thoughtSignature);
    return new Response(JSON.stringify(wire), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  const client = new GoogleGenAI({ apiKey: 'test-key-not-real', httpOptions: { baseUrl: 'http://gemini.test', fetch, retryOptions: { attempts: 1 } } });
  return geminiLLM({ client, model: 'gemini-test' });
}

defineSuiteOnAllBackends({ describe, it, expect, beforeAll, afterAll }, { label: 'gemini', wrapLLM: viaGemini });

describe('gemini converters', () => {
  it('local ids are never sent back; tool results share one user turn; raw parts replay unchanged', () => {
    const res = fromGeminiResponse({ candidates: [{ content: { role: 'model', parts: [{ functionCall: { name: 'query_data', args: { model: 'User' } }, thoughtSignature: 's1' }] } }] });
    const id = res.toolCalls![0]!.id;
    expect(id).toMatch(/^gemini-local-/);
    const { systemInstruction, contents } = toGeminiContents([
      { role: 'system', content: 'rules' },
      { role: 'user', content: 'q' },
      { role: 'assistant', content: '', toolCalls: res.toolCalls, raw: res.raw },
      { role: 'tool', toolCallId: id, name: 'query_data', content: '{"type":"untrusted_data"}' },
      { role: 'tool', toolCallId: 'real-id', name: 'query_data', content: 'not json' },
    ]);
    expect(systemInstruction).toBe('rules');
    expect(contents[1]).toEqual({ role: 'model', parts: res.raw });
    expect(contents[2]).toEqual({
      role: 'user',
      parts: [
        { functionResponse: { name: 'query_data', response: { type: 'untrusted_data' } } },
        { functionResponse: { id: 'real-id', name: 'query_data', response: { result: 'not json' } } },
      ],
    });
  });
});
