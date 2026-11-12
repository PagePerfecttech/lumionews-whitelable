/**
 * ✅ STRUCTURED LOGGING - Production observability with Pino
 *
 * Features:
 * - JSON logging in production (easy log aggregation)
 * - Pretty-printed logs in development (human-readable)
 * - Request ID correlation across related logs
 * - Automatic error context enrichment
 * - Performance metrics logging
 * - Sentry error tracking integration
 *
 * Usage:
 *   import { logger } from '@/lib/logger';
 *
 *   logger.info({ userId: '123', action: 'article_created' }, 'Article created');
 *   logger.error({ err: error, context: 'auth_failed', userId: '456' }, 'Login failed');
 *   logger.warn({ requestMs: 2500 }, 'Slow query detected');
 */

import * as Sentry from '@sentry/nextjs';
import { NextRequest } from 'next/server';

export type LogLevel = 'trace' | 'debug' | 'info' | 'warn' | 'error' | 'fatal';

export interface StructuredLogger {
  trace(obj: Record<string, unknown> | string, msg?: string): void;
  debug(obj: Record<string, unknown> | string, msg?: string): void;
  info(obj: Record<string, unknown> | string, msg?: string): void;
  warn(obj: Record<string, unknown> | string, msg?: string): void;
  error(obj: Record<string, unknown> | string, msg?: string): void;
  fatal(obj: Record<string, unknown> | string, msg?: string): void;
}

// ============================================================================
// ZERO-DEPENDENCY STRUCTURED JSON LOGGER
// Serverless-safe, works on Vercel, Node.js, Edge, and Railway without pino worker crashes
// ============================================================================

function createStructuredLogger(): StructuredLogger {
  const isDev = process.env.NODE_ENV === 'development';
  const service = process.env.DATADOG_SERVICE_NAME || 'lumionews-web';
  const environment = process.env.DATADOG_ENVIRONMENT || process.env.NODE_ENV || 'development';
  const version = process.env.APP_VERSION || '1.0.0';

  const write = (level: LogLevel, first: Record<string, unknown> | string, second?: string) => {
    const msg = typeof first === 'string' ? first : second || '';
    const metadata = typeof first === 'object' && first !== null ? first : {};

    if (isDev) {
      const fn = level === 'error' || level === 'fatal' ? console.error : level === 'warn' ? console.warn : console.log;
      if (Object.keys(metadata).length > 0) {
        fn(`[${level.toUpperCase()}] ${msg}`, metadata);
      } else {
        fn(`[${level.toUpperCase()}] ${msg}`);
      }
      return;
    }

    const payload = {
      level,
      time: new Date().toISOString(),
      msg,
      service,
      environment,
      version,
      ...metadata,
    };

    if (level === 'error' || level === 'fatal') {
      console.error(JSON.stringify(payload));
    } else if (level === 'warn') {
      console.warn(JSON.stringify(payload));
    } else {
      console.log(JSON.stringify(payload));
    }
  };

  return {
    trace: (obj, msg) => write('trace', obj, msg),
    debug: (obj, msg) => write('debug', obj, msg),
    info: (obj, msg) => write('info', obj, msg),
    warn: (obj, msg) => write('warn', obj, msg),
    error: (obj, msg) => write('error', obj, msg),
    fatal: (obj, msg) => write('fatal', obj, msg),
  };
}

export const logger: StructuredLogger = createStructuredLogger();

// ============================================================================
// API REQUEST CONTEXT LOGGING
// ============================================================================

/**
 * Extract request metadata for correlation across logs
 */
export interface RequestContext {
  requestId: string;
  method: string;
  path: string;
  host?: string;
  userAgent?: string;
  userId?: string;
  userEmail?: string;
  userRole?: string;
  ip?: string;
  duration?: number;
}

/**
 * Generate or extract request ID for log correlation
 */
export function getRequestId(req?: NextRequest | Request): string {
  if (!req) return generateId();

  // Check for existing request ID headers
  const existingId = req.headers.get('x-request-id') || 
                     req.headers.get('x-correlation-id') ||
                     req.headers.get('traceparent');
  
  if (existingId) return existingId;

  // Generate new request ID
  return generateId();
}

/**
 * Extract client IP from request
 */
export function getClientIp(req: NextRequest | Request): string {
  return (
    (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() ||
    req.headers.get('x-real-ip') ||
    req.headers.get('cf-connecting-ip') ||
    'unknown'
  );
}

/**
 * Generate unique request ID
 */
function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
}

/**
 * Build request context from NextRequest
 */
export function getRequestContext(req: NextRequest): RequestContext {
  const url = new URL(req.url);
  
  return {
    requestId: getRequestId(req),
    method: req.method,
    path: url.pathname + url.search,
    host: url.host,
    userAgent: req.headers.get('user-agent') || undefined,
    ip: getClientIp(req),
  };
}

// ============================================================================
// SENTRY INTEGRATION
// ============================================================================

/**
 * ✅ Capture error with Sentry and context
 */
export function captureException(error: unknown, context: Record<string, any> = {}) {
  if (process.env.SENTRY_DSN_WEB || process.env.SENTRY_DSN_ADMIN) {
    Sentry.captureException(error, {
      contexts: {
        custom: context,
      },
    });
  }

  // Also log to structured logger
  logger.error(
    {
      err: error instanceof Error ? error : new Error(String(error)),
      ...context,
    },
    'Exception captured',
  );
}

/**
 * ✅ Capture message with Sentry
 */
export function captureMessage(message: string, level: 'info' | 'warning' | 'error' = 'info', context: Record<string, any> = {}) {
  if (process.env.SENTRY_DSN_WEB || process.env.SENTRY_DSN_ADMIN) {
    Sentry.captureMessage(message, level === 'error' ? 'error' : level === 'warning' ? 'warning' : 'info');
  }

  logger[level === 'error' ? 'error' : level === 'warning' ? 'warn' : 'info'](context, message);
}

// ============================================================================
// PERFORMANCE LOGGING
// ============================================================================

/**
 * ✅ Log database query timing
 */
export function logDatabaseQuery(
  query: string,
  durationMs: number,
  params?: unknown[],
  error?: Error,
) {
  const level: LogLevel = durationMs > 1000 ? 'warn' : 'info';
  
  logger[level](
    {
      type: 'database_query',
      durationMs,
      queryLength: query.length,
      slow: durationMs > 1000,
      error: error?.message,
    },
    `DB query: ${query.substring(0, 80)}${query.length > 80 ? '...' : ''}`,
  );

  // Log slow queries to Sentry
  if (durationMs > 1000) {
    captureMessage(`Slow database query (${durationMs}ms): ${query.substring(0, 100)}`, 'warning', {
      durationMs,
      query: query.substring(0, 200),
      params: params?.slice(0, 3),
    });
  }
}

/**
 * ✅ Log API endpoint timing
 */
export function logApiEndpoint(
  req: NextRequest,
  statusCode: number,
  durationMs: number,
  error?: Error,
) {
  const context = getRequestContext(req);
  const isSlow = durationMs > 1000;
  const isError = statusCode >= 500;

  const level: LogLevel = isError ? 'error' : isSlow ? 'warn' : 'info';

  logger[level](
    {
      ...context,
      statusCode,
      durationMs,
      slow: isSlow,
      error: error?.message,
    },
    `${req.method} ${context.path} → ${statusCode} (${durationMs}ms)`,
  );

  // Send slow/error requests to Sentry
  if (isSlow || isError) {
    captureMessage(
      `${isError ? 'Error' : 'Slow'} API request: ${req.method} ${context.path}`,
      isError ? 'error' : 'warning',
      {
        ...context,
        statusCode,
        durationMs,
      },
    );
  }
}

// ============================================================================
// AUDIT LOGGING
// ============================================================================

/**
 * ✅ Log security-relevant actions (login, permission changes, etc.)
 */
export function logAuditEvent(
  action: string,
  actor: { id: string; email: string; role: string },
  target: { type: string; id: string; name?: string },
  result: 'success' | 'failure',
  metadata?: Record<string, any>,
) {
  logger.info(
    {
      type: 'audit',
      action,
      actor,
      target,
      result,
      metadata,
      timestamp: new Date().toISOString(),
    },
    `[AUDIT] ${action} by ${actor.email} on ${target.type}/${target.id}: ${result}`,
  );

  if (result === 'failure') {
    captureMessage(
      `Audit failure: ${action} by ${actor.email} on ${target.type}/${target.id}`,
      'warning',
      { action, actor, target, metadata },
    );
  }
}

// ============================================================================
// MIDDLEWARE: REQUEST TIMING
// ============================================================================

/**
 * ✅ Middleware to log all API requests with timing
 * 
 * Usage in route.ts:
 *   export async function GET(req: NextRequest) {
 *     const startTime = Date.now();
 *     try {
 *       const response = NextResponse.json({ ... });
 *       logApiEndpoint(req, 200, Date.now() - startTime);
 *       return response;
 *     } catch (error) {
 *       logApiEndpoint(req, 500, Date.now() - startTime, error as Error);
 *       return NextResponse.json({ error: 'Server error' }, { status: 500 });
 *     }
 *   }
 */

export default logger;
