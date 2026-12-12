/** Every error tenant-ai throws or returns to the AI. Messages never contain secrets or data. */
export type TenantAIErrorCode =
  | 'NO_TENANT' // no tenant context (S12)
  | 'NO_USER' // ask()/query() without a user (S8)
  | 'INVALID_PLAN' // plan failed validation (S6) — the AI may retry
  | 'PERMISSION_DENIED' // PermissionEngine said no (S8)
  | 'RATE_LIMITED' // per-tenant / per-user limit (S7)
  | 'TIMEOUT' // query took longer than timeoutMs (S7)
  | 'EXECUTION_FAILED' // database error (details are NOT passed on)
  | 'INTEGRITY_ERROR' // a joined row belonged to another tenant → refused (S12)
  | 'AUDIT_FAILED' // audit entry could not be written → no data returned (S9)
  | 'MAX_ITERATIONS' // the AI kept calling tools
  | 'NOT_FOUND' // no such record / pending action in THIS tenant (Phase 6)
  | 'ACTION_CLOSED' // the action was already rejected, failed or expired (Phase 6)
  | 'CONFIG'; // startup configuration problem

export class TenantAIError extends Error {
  readonly code: TenantAIErrorCode;
  constructor(code: TenantAIErrorCode, message: string) {
    super(`[tenant-ai] ${message}`);
    this.name = 'TenantAIError';
    this.code = code;
  }
}

/** Plan errors the AI can fix and retry. Everything else stops `ask()`. */
export function isRetryable(err: unknown): boolean {
  return err instanceof TenantAIError && (err.code === 'INVALID_PLAN' || err.code === 'TIMEOUT');
}
