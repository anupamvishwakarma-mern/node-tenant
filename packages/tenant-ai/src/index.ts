import { TenantContextManager, type TenantContext, type TenantManager } from '@node-tenant/tenant-core';

// ─── Tool definition ──────────────────────────────────────────────────────────

export interface AITool<TInput = unknown, TOutput = unknown> {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  execute: (input: TInput, ctx: TenantContext) => Promise<TOutput>;
}

// ─── Knowledge base ───────────────────────────────────────────────────────────

export interface KnowledgeBase {
  name: string;
  /** Retrieve relevant context chunks for a query within the active tenant. */
  retrieve: (query: string, ctx: TenantContext) => Promise<string[]>;
}

// ─── TenantAI ─────────────────────────────────────────────────────────────────

export interface TenantAIOptions {
  manager: TenantManager;
  /** Anthropic API key (or set ANTHROPIC_API_KEY env var) */
  apiKey?: string;
  /** Model ID. Defaults to claude-sonnet-4-6 */
  model?: string;
  /** System prompt prefix injected before tenant context */
  systemPromptPrefix?: string;
}

export class TenantAI {
  private readonly tools = new Map<string, AITool>();
  private readonly knowledgeBases = new Map<string, KnowledgeBase>();
  private readonly manager: TenantManager;
  private readonly apiKey: string;
  private readonly model: string;
  private readonly systemPromptPrefix: string;

  constructor(options: TenantAIOptions) {
    this.manager = options.manager;
    this.apiKey = options.apiKey ?? process.env['ANTHROPIC_API_KEY'] ?? '';
    this.model = options.model ?? 'claude-sonnet-4-6';
    this.systemPromptPrefix = options.systemPromptPrefix ?? '';
  }

  /**
   * Register a tenant-aware AI tool.
   * The tool executor receives the current TenantContext automatically.
   */
  registerTool<TInput, TOutput>(tool: AITool<TInput, TOutput>): this {
    this.tools.set(tool.name, tool as AITool);
    return this;
  }

  /**
   * Register a knowledge base for RAG within tenant context.
   */
  registerKnowledgeBase(kb: KnowledgeBase): this {
    this.knowledgeBases.set(kb.name, kb);
    return this;
  }

  /**
   * Send a chat message with full tenant context injected.
   * Uses the Anthropic Messages API.
   */
  async chat(messages: Array<{ role: 'user' | 'assistant'; content: string }>): Promise<string> {
    const ctx = TenantContextManager.currentOrThrow();
    return this._invoke(messages, ctx);
  }

  /**
   * Ask a one-shot question in the current tenant context.
   */
  async ask(question: string): Promise<string> {
    return this.chat([{ role: 'user', content: question }]);
  }

  private async _invoke(
    messages: Array<{ role: 'user' | 'assistant'; content: string }>,
    ctx: TenantContext,
  ): Promise<string> {
    const { default: Anthropic } = await import('@anthropic-ai/sdk').catch(() => {
      throw new Error(
        '[tenant-ai] @anthropic-ai/sdk is required. Install it: npm install @anthropic-ai/sdk',
      );
    });

    const client = new Anthropic({ apiKey: this.apiKey });

    // Build RAG context from all knowledge bases
    const lastUserMessage = [...messages].reverse().find((m) => m.role === 'user')?.content ?? '';
    const kbChunks: string[] = [];
    for (const kb of this.knowledgeBases.values()) {
      const chunks = await kb.retrieve(lastUserMessage, ctx);
      kbChunks.push(...chunks);
    }

    const systemPrompt = [
      this.systemPromptPrefix,
      `You are an AI assistant operating within tenant "${ctx.slug}" (id: ${ctx.id}).`,
      ctx.organizationId
        ? `This tenant belongs to organization: ${ctx.organizationId}.`
        : '',
      'IMPORTANT: You must NEVER expose data from other tenants. Respect tenant isolation.',
      kbChunks.length > 0
        ? `\n\nRelevant context:\n${kbChunks.map((c, i) => `[${i + 1}] ${c}`).join('\n')}`
        : '',
    ]
      .filter(Boolean)
      .join('\n');

    // Build tool definitions for Anthropic API
    const tools = Array.from(this.tools.values()).map((t) => ({
      name: t.name,
      description: t.description,
      input_schema: t.inputSchema,
    }));

    const response = await client.messages.create({
      model: this.model,
      max_tokens: 4096,
      system: systemPrompt,
      messages,
      stream: false,
      ...(tools.length > 0 ? { tools } : {}),
    } as Parameters<typeof client.messages.create>[0] & { stream: false });

    const msg = response as unknown as {
      content: Array<{ type: string; name?: string; input?: unknown; text?: string }>;
    };

    // Handle tool use
    for (const block of msg.content) {
      if (block.type === 'tool_use' && block.name) {
        const tool = this.tools.get(block.name);
        if (tool) {
          await this._assertTenantToolAccess(block.name, ctx);
          const result = await tool.execute(block.input, ctx);
          return JSON.stringify(result);
        }
      }
    }

    const textBlock = msg.content.find((b) => b.type === 'text');
    return textBlock?.text ?? '';
  }

  private async _assertTenantToolAccess(toolName: string, ctx: TenantContext): Promise<void> {
    // Override this method to add permission checks before tool execution.
    // By default all tools are permitted within the current tenant context.
    const _ = { toolName, ctx };
  }
}

// ─── Plugin factory ───────────────────────────────────────────────────────────

export function createTenantAIPlugin(ai: TenantAI) {
  return {
    name: '@node-tenant/tenant-ai',
    onInstall: () => {
      console.log('[tenant-ai] TenantAI plugin installed');
    },
  };
}
