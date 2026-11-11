/**
 * ✅ API ENDPOINT LOGGING WRAPPER
 *
 * Automatically logs all API requests with timing, status, errors, and user context.
 * Reduces boilerplate - just wrap your route handler with this function.
 *
 * Usage:
 *   import { withLogging } from '@/lib/api-logger';
 *
 *   export const GET = withLogging(async (req) => {
 *     const data = await prisma.articles.findMany();
 *     return NextResponse.json({ data });
 *   });
 *
 * Automatically logs:
 *   ✅ Request method, path, status code, duration
 *   ✅ User ID, email, role (if authenticated)
 *   ✅ Error details (if request fails)
 *   ✅ Request ID for correlation
 *   ✅ Performance warnings (slow queries > 1s)
 */

import { NextRequest, NextResponse } from 'next/server';
import { logger, getRequestContext, logApiEndpoint, captureException } from './logger';
import { auth } from './auth';

type Handler = (req: NextRequest, ...args: any[]) => Promise<Response | NextResponse>;

/**
 * Wrap any API route handler to automatically log requests
 * 
 * @param handler The original GET/POST/PUT/DELETE handler function
 * @returns Wrapped handler with automatic logging
 * 
 * @example
 *   export const POST = withLogging(async (req) => {
 *     const body = await req.json();
 *     return NextResponse.json({ success: true });
 *   });
 */
export function withLogging(handler: Handler): Handler {
  return async (req: NextRequest, ...args: any[]) => {
    const startTime = Date.now();
    const context = getRequestContext(req);

    try {
      // Enrich context with authenticated user info if available
      try {
        const session = await auth();
        if (session?.user) {
          context.userId = (session.user as any).id;
          context.userEmail = session.user.email || undefined;
          context.userRole = (session.user as any).role || undefined;
        }
      } catch {
        // Auth may fail for public endpoints - that's fine
      }

      // Execute the actual handler
      const response = await handler(req, ...args);

      // Extract status code
      const status = response instanceof NextResponse ? response.status : 200;

      // Log success
      const duration = Date.now() - startTime;
      logApiEndpoint(req, status, duration);

      // Set request ID header on response (for client correlation)
      if (response instanceof NextResponse) {
        response.headers.set('x-request-id', context.requestId);
      }

      return response;
    } catch (error: unknown) {
      const duration = Date.now() - startTime;
      const err = error instanceof Error ? error : new Error(String(error));

      // Log error
      logger.error(
        {
          ...context,
          error: err.message,
          stack: err.stack?.split('\n').slice(0, 3).join('\n'),
          durationMs: duration,
        },
        `[ERROR] ${req.method} ${context.path}`,
      );

      // Capture in Sentry
      captureException(error, {
        ...context,
        durationMs: duration,
      });

      // Return proper error response
      return NextResponse.json(
        { error: 'Internal server error', requestId: context.requestId },
        { status: 500, headers: { 'x-request-id': context.requestId } },
      );
    }
  };
}

/**
 * Variant: Log only slow requests (> threshold ms)
 * Useful for high-traffic endpoints where logging every request is noisy
 */
export function withSlowLogging(handler: Handler, thresholdMs = 1000): Handler {
  return async (req: NextRequest, ...args: any[]) => {
    const startTime = Date.now();
    const context = getRequestContext(req);

    try {
      const response = await handler(req, ...args);
      const duration = Date.now() - startTime;

      if (duration > thresholdMs) {
        const status = response instanceof NextResponse ? response.status : 200;
        logger.warn(
          {
            ...context,
            durationMs: duration,
            statusCode: status,
            slow: true,
          },
          `[SLOW] ${req.method} ${context.path} took ${duration}ms`,
        );
      }

      if (response instanceof NextResponse) {
        response.headers.set('x-request-id', context.requestId);
      }

      return response;
    } catch (error: unknown) {
      const duration = Date.now() - startTime;
      const err = error instanceof Error ? error : new Error(String(error));

      logger.error(
        {
          ...context,
          error: err.message,
          durationMs: duration,
        },
        `[ERROR] ${req.method} ${context.path}`,
      );

      captureException(error, { ...context, durationMs: duration });

      return NextResponse.json(
        { error: 'Internal server error', requestId: context.requestId },
        { status: 500, headers: { 'x-request-id': context.requestId } },
      );
    }
  };
}

/**
 * Extract specific fields from request for structured logging
 */
export async function extractRequestInfo(req: NextRequest) {
  return {
    method: req.method,
    path: new URL(req.url).pathname,
    searchParams: Object.fromEntries(new URL(req.url).searchParams),
    headers: {
      contentType: req.headers.get('content-type'),
      userAgent: req.headers.get('user-agent'),
      authorization: req.headers.get('authorization') ? '***' : undefined,
    },
    // Safely parse body if it's JSON
    body: req.method !== 'GET' && req.method !== 'HEAD'
      ? await req.clone()
          .json()
          .then(j => typeof j === 'object' ? Object.keys(j).slice(0, 5) : j)
          .catch(() => '<unparseable>')
      : undefined,
  };
}
