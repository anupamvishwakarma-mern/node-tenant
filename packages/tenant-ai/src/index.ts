/**
 * @node-tenant/ai — a secure data gateway between YOUR AI and the current tenant's data.
 *
 * The AI never gets your database: it can only send a structured query plan, which the
 * gateway validates, scopes to the tenant from the request context, runs read-only,
 * filters, and audits. No AI SDK is bundled — bring any provider or a local model.
 */
export { createTenantAI, dataMessage as formatQueryResult, knowledgeMessage as formatKnowledgeResult } from './gateway.js';
export {
  chunkText,
  createMemoryConversationStore,
  createMemoryKnowledgeStore,
  createMongooseKnowledgeStore,
  createPrismaKnowledgeStore,
  createTenantKnowledge,
  MAX_KNOWLEDGE_HITS,
  scopedKey,
} from './knowledge.js';
export type {
  ConversationStore,
  ConversationTurn,
  EmbedFunction,
  IngestOptions,
  KnowledgeChunk,
  KnowledgeHit,
  KnowledgeOptions,
  KnowledgeSearch,
  KnowledgeStore,
  TenantKnowledge,
} from './knowledge.js';
export type { AskOptions, SearchOptions, QueryOptions, QueryResult, TenantAI, TenantAIOptions, TenantLike } from './gateway.js';
export { TenantAIError, isRetryable } from './errors.js';
export type { TenantAIErrorCode } from './errors.js';
export { KNOWLEDGE_TOOL_NAME, QUERY_TOOL_NAME } from './prompt.js';
export { createMemoryActionStore, PROPOSE_TOOL_NAME, proposalMessage as formatProposalResult } from './writes.js';
export type { ActionStatus, PendingAction, PendingActionStore, WriteRules, WritesOptions } from './writes.js';
export { SENSITIVE_TERMS, isSensitiveFieldName } from './sensitive.js';
export { REDACTED } from './output.js';
export { PII_PATTERNS, REDACT_STRATEGIES } from './redact.js';
export type { DefinitionFilter, DefinitionInput, DefinitionObject } from './definitions.js';
export type { PiiPattern, RedactStrategy } from './redact.js';
export { createMongooseDiscovery } from './discovery/mongoose.js';
export { createPrismaDiscovery } from './discovery/prisma.js';
export { AGGREGATE_FNS, FILTER_OPS } from './types.js';
export type {
  AIAuditEntry,
  AILimits,
  AIModelSource,
  AIUser,
  AggregateFn,
  CompiledFilter,
  CompiledInclude,
  CompiledQuery,
  DiscoveredEntity,
  DiscoveredField,
  DiscoveredRelation,
  DiscoveryAdapter,
  ExecutionContext,
  ExecutorResult,
  FieldType,
  FilterOp,
  LLMFunction,
  LLMMessage,
  LLMResponse,
  LLMToolCall,
  PlanValue,
  QueryPlan,
  RateLimit,
  ToolDefinition,
} from './types.js';
