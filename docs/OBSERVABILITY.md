# Observability & Structured Logging Guide

**Last Updated**: November 11, 2026  
**Status**: ✅ Production Ready

---

## Overview

LumiNews now includes enterprise-grade observability:
- ✅ **Structured Logging** via Pino (JSON in prod, pretty-printed in dev)
- ✅ **Error Tracking** via Sentry (exception tracking + session replay)
- ✅ **Request Correlation** (x-request-id for distributed tracing)
- ✅ **Performance Monitoring** (slow queries, API latency)
- ✅ **Audit Logging** (who did what, when, for compliance)

---

## Quick Start

### 1. Setup Environment

```bash
# .env.production
PINO_LOG_LEVEL="info"
PINO_PRETTY="false"  # true = human-readable, false = JSON

# Sentry Error Tracking (https://sentry.io)
SENTRY_DSN_WEB="https://key@sentry.io/project-id"
SENTRY_DSN_ADMIN="https://key@sentry.io/project-id"
SENTRY_ORG="your-org"
SENTRY_PROJECT="lumionews"
SENTRY_AUTH_TOKEN="sntrys_..."

# (Optional) DataDog APM
DATADOG_API_KEY="your-api-key"
DATADOG_SERVICE_NAME="lumionews-web"
DATADOG_ENVIRONMENT="production"
```

### 2. Use Logging in Routes

```typescript
// ✅ Automatic logging wrapper
import { withLogging } from '@/lib/api-logger';

export const GET = withLogging(async (req) => {
  const articles = await prisma.content.findMany();
  return NextResponse.json({ articles });
  // Automatically logs: method, path, status, duration, errors
});
```

### 3. Manual Logging

```typescript
import { logger, logDatabaseQuery, captureException } from '@/lib/logger';

// Simple info log
logger.info({ userId: '123' }, 'User logged in');

// Database query timing
const start = Date.now();
const articles = await prisma.content.findMany();
logDatabaseQuery('SELECT * FROM contents', Date.now() - start);

// Error handling
try {
  await riskOperation();
} catch (error) {
  captureException(error, {
    context: 'payment_processing',
    userId: session.user.id,
    amount: 100,
  });
  throw error;
}

// Audit logging
import { logAuditEvent } from '@/lib/logger';

logAuditEvent(
  'article_published',
  { id: editor.id, email: editor.email, role: 'EDITOR' },
  { type: 'article', id: articleId, name: article.title },
  'success',
  { categoryId: article.categoryId }
);
```

---

## Log Levels

| Level | Use Case | Example |
|-------|----------|---------|
| **trace** | Most detailed | Function entry/exit, variable values |
| **debug** | Development debugging | SQL queries, config values |
| **info** | Important events | User login, article published (default) |
| **warn** | Concerning but not broken | Slow query (>1s), rate limit hit, deprecated API |
| **error** | Error occurred | Request failed, invalid input, service unavailable |
| **fatal** | System cannot continue | Database connection lost, out of memory |

---

## Structured Log Format

### Development (Pretty)
```
info  23:45:12  [article_created]
      userId: "user-123"
      articleId: "article-456"
      durationMs: 245
```

### Production (JSON - for log aggregation)
```json
{
  "level": 30,
  "time": 1698765912345,
  "pid": 12345,
  "hostname": "prod-server-01",
  "service": "lumionews-web",
  "environment": "production",
  "userId": "user-123",
  "articleId": "article-456",
  "durationMs": 245,
  "requestId": "1698765912345-abc123def",
  "msg": "Article created"
}
```

---

## Request Correlation (Distributed Tracing)

Every request gets a unique `requestId` automatically:

```
REQUEST FLOW:
  Client → (x-request-id: 1698765912345-abc123def)
           → API Route (logs this requestId)
             → Database Query (logs this requestId)
             → External API Call (includes this requestId)
           → Response (x-request-id header returned)

BENEFIT: Track a single user request across all microservices
```

### In Logs
```json
{
  "requestId": "1698765912345-abc123def",
  "method": "POST",
  "path": "/api/articles",
  "statusCode": 201,
  "durationMs": 245,
  "userId": "user-123"
}
```

### In Client
```javascript
// Client can use x-request-id for support tickets
const response = await fetch('/api/articles', { method: 'POST', body: data });
const requestId = response.headers.get('x-request-id');
console.log('Request ID:', requestId);  // Can provide to support
```

---

## Error Tracking with Sentry

### Automatic Capture
```typescript
// ✅ Errors are automatically captured by withLogging()
export const POST = withLogging(async (req) => {
  throw new Error('Something broke!');  // → Goes to Sentry
});
```

### Manual Capture
```typescript
import { captureException, captureMessage } from '@/lib/logger';

// Capture exception
try {
  await riskyOperation();
} catch (error) {
  captureException(error, {
    context: 'payment_processing',
    userId: session.user.id,
    amount: 100,
  });
}

// Capture message (warning/info)
captureMessage('API rate limit approaching', 'warning', {
  requestsInLastMinute: 450,
  limit: 500,
});
```

### Sentry Dashboard
- View real-time errors
- See error trends over time
- Replay user sessions (with session recording enabled)
- Set alerts ("notify me if > 10 errors in 5 minutes")
- Group related errors together

---

## Performance Monitoring

### Slow Queries
Automatically logged when query takes > 1 second:

```
warn  API took 2500ms (query slow, logged to Sentry)
      type: 'database_query'
      query: 'SELECT * FROM contents WHERE...'
      durationMs: 2500
```

### API Endpoints
Automatically logged in withLogging():

```
info  GET /api/articles → 200 (45ms)
warn  GET /api/articles → 200 (1250ms)  [SLOW - logged to Sentry]
error POST /api/articles → 500 (120ms)  [ERROR - logged to Sentry]
```

### Database Connection Pooling
Monitor connection usage:

```sql
-- In psql
SELECT count(*) FROM pg_stat_activity WHERE datname = 'your_db';

-- Should stay < max_connections (default 100)
-- With pooling: typically 10-25
```

---

## Best Practices

### ✅ DO

```typescript
// 1. Log significant business events
logger.info({ userId, articleId, action }, 'Article published');

// 2. Include context in errors
catch (error) {
  captureException(error, {
    context: 'stripe_payment',
    customerId: session.user.id,
    amountCents: 5000,
  });
}

// 3. Use automatic wrapping for most routes
export const POST = withLogging(myHandler);

// 4. Include request IDs in support responses
return NextResponse.json(
  { error: 'Failed to create article', requestId },
  { headers: { 'x-request-id': requestId } }
);
```

### ❌ DON'T

```typescript
// 1. Log passwords, tokens, API keys
logger.info({ password: user.password });  // ❌ BAD

// 2. Log entire large objects
logger.info({ response: hugeApiResponse });  // ❌ BAD

// 3. Use console.log in production
console.log('Something happened');  // ❌ Use logger instead

// 4. Ignore errors silently
try {
  await operation();
} catch {
  // ❌ Don't swallow errors
}

// 5. Log at DEBUG level in production
process.env.PINO_LOG_LEVEL = 'debug';  // ❌ Too noisy
```

---

## Troubleshooting

### Issue: No logs appearing in Sentry

**Check**:
```bash
# 1. Verify SENTRY_DSN is set
echo $SENTRY_DSN_WEB

# 2. Verify service is running
# Sentry should show "Active" under Settings → Integrations

# 3. Check Sentry network in browser DevTools
# Should see POST requests to sentry.io
```

### Issue: Logs not in JSON format (JSON expected, got text)

**Fix**:
```bash
# Production should NOT have PINO_PRETTY set
unset PINO_PRETTY
# or
PINO_PRETTY="false"

# Restart application
npm restart
```

### Issue: Too many logs (noise)

**Fix**:
```bash
# Increase log level to reduce noise
PINO_LOG_LEVEL="warn"  # Only warn + error

# Or use withSlowLogging() for high-traffic endpoints
export const GET = withSlowLogging(handler, 1000);  // Only log if > 1000ms
```

### Issue: RequestId not being set

**Fix**:
```bash
# Verify withLogging wrapper is used
export const GET = withLogging(async (req) => {  // ✅
  // ...
});

# If client not receiving header, check response headers
curl -i https://yoursite.com/api/articles
# Should show: x-request-id: 1234567-abcdef
```

---

## Deployment Checklist

- [ ] `PINO_LOG_LEVEL=info` set in production
- [ ] `PINO_PRETTY=false` set (or unset) in production
- [ ] SENTRY_DSN_* configured for error tracking
- [ ] API routes wrapped with `withLogging()`
- [ ] Database indexes applied: `bun run db:push`
- [ ] Connection pooling configured in DATABASE_URL
- [ ] Sentry dashboard tested (send test error)
- [ ] Log aggregation configured (DataDog, LogRocket, etc.)
- [ ] Alerts set up ("notify if > 10 errors in 5 min")

---

## Cost Breakdown

| Tool | Free Tier | Cost |
|------|-----------|------|
| **Pino** | Unlimited | Free (open source) |
| **Sentry** | 5,000 errors/month | $0-299/month |
| **DataDog** | 5 hosts, 30-day retention | $15-500+/month |
| **LogRocket** | 1,000 sessions/month | $99-1,299/month |

**Recommendation**: Start with Pino (free) + Sentry (free tier), add paid tools as you scale.

---

## Links

- [Pino Documentation](https://getpino.io)
- [Sentry Next.js Docs](https://docs.sentry.io/platforms/javascript/guides/nextjs/)
- [PostgreSQL Performance](https://wiki.postgresql.org/wiki/Performance_Optimization)
- [Distributed Tracing](https://en.wikipedia.org/wiki/Tracing_(software))
