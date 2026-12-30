import type { TenantContext, TenantResolverFn } from './types.js';
import type { TenantManager } from './manager.js';
import { runRequestInContext } from './request-context.js';

/** The parts of a Node.js / Express response the middleware needs. */
export interface MiddlewareResponse {
  statusCode: number;
  setHeader(name: string, value: string): unknown;
  end(body?: string): unknown;
}

export type NextFunction = (err?: unknown) => void;

/** Connect-style middleware: works with Express, Connect and plain `node:http`. */
export type ConnectMiddleware<TRequest = any, TResponse = any> = (
  req: TRequest,
  res: TResponse,
  next: NextFunction,
) => Promise<void>;

export interface TenantHttpMiddlewareOptions<TRequest = any, TResponse = any> {
  /** If true (default), requests without a tenant get 401. */
  required?: boolean;
  /** Custom response when no tenant is found (instead of 401 JSON). */
  onNotFound?: (req: TRequest, res: TResponse, next: NextFunction) => void;
}

function sendJson(res: MiddlewareResponse, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

/**
 * Build a connect-style middleware that:
 * 1. finds the tenant with `resolver`,
 * 2. answers 401 (not found) / 403 (suspended or inactive),
 * 3. runs the rest of the request inside the tenant context.
 */
export function createHttpTenantMiddleware<TRequest = any, TResponse extends MiddlewareResponse = any>(
  manager: TenantManager,
  resolver: TenantResolverFn<TRequest>,
  options: TenantHttpMiddlewareOptions<TRequest, TResponse> = {},
): ConnectMiddleware<TRequest, TResponse> {
  const required = options.required ?? true;

  // async so that a rejecting onNotFound is awaited below and reaches next(err), not the process.
  const notFound = async (req: TRequest, res: TResponse, next: NextFunction) => {
    if (!required) return next();
    if (options.onNotFound) return options.onNotFound(req, res, next);
    sendJson(res, 401, { error: 'Tenant not found' });
  };

  return async (req, res, next) => {
    let ctx: TenantContext;
    try {
      const result = await resolver(req);
      if (!result) return await notFound(req, res, next);

      const tenant = await manager.getTenant(result.tenantId);
      if (!tenant) return await notFound(req, res, next);

      if (tenant.status !== 'active') {
        sendJson(res, 403, { error: `Tenant is ${tenant.status}` });
        return;
      }

      ctx = {
        id: tenant.id,
        slug: tenant.slug,
        strategy: tenant.strategy,
        organizationId: tenant.organizationId,
        config: tenant.config,
      };
      await manager.notifyResolved(ctx);
    } catch (err) {
      return next(err);
    }

    runRequestInContext(req, ctx, () => next());
  };
}
