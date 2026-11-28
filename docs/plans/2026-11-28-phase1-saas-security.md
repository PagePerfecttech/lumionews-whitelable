# Phase 1: SaaS Security & Tenant Isolation — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Make NewsLinks safe for onboarding paying clients — superadmin auth, user creation on registration, tenant-scoped admin sessions, and suspended tenant enforcement.

**Architecture:** The codebase already has `tenantId` on User, Content, Category, Ad, SiteConfig, and EpaperEdition models. Auth uses NextAuth v5 with JWT strategy. The middleware already does tenant routing. We add: (1) superadmin password gate, (2) user creation in `/api/saas/register`, (3) `tenantId` on the JWT so every admin session is scoped, (4) tenant filtering in admin API queries.

**Tech Stack:** Next.js 16, NextAuth v5, Prisma 6, PostgreSQL, bcryptjs, TypeScript

---

## Task 1: Superadmin Auth Gate

**Problem:** `/superadmin` is wide open — anyone can access it. Must require a password.

**Files:**
- Modify: `apps/web/src/middleware.ts` (lines 65-71)
- Create: `apps/web/src/app/superadmin/login/page.tsx`
- Create: `apps/web/src/app/api/superadmin/auth/route.ts`
- Modify: `apps/web/src/app/superadmin/page.tsx`

**Step 1: Add `SUPERADMIN_PASSWORD` to `.env`**

In `.env` on VPS and `.env.example` locally, add:
```
SUPERADMIN_PASSWORD=your-secure-password-here
```

**Step 2: Create superadmin login page**

Create `apps/web/src/app/superadmin/login/page.tsx`:
- Simple password-only form (no username — this is a platform-level master password)
- On submit, POST to `/api/superadmin/auth` with the password
- On success, sets a `superadmin-token` cookie and redirects to `/superadmin`
- Styled consistently with the existing admin login page

**Step 3: Create superadmin auth API**

Create `apps/web/src/app/api/superadmin/auth/route.ts`:
- POST: Accepts `{ password }`, compares against `process.env.SUPERADMIN_PASSWORD`
- Uses `crypto.timingSafeEqual` to prevent timing attacks
- On match: generates a signed HMAC token (`sha256(secret + timestamp)`), sets `superadmin-token` cookie (httpOnly, secure, sameSite=strict, 24h expiry)
- Returns `{ success: true }`
- DELETE: Clears the cookie (logout)

**Step 4: Gate superadmin in middleware**

Modify `apps/web/src/middleware.ts` lines 65-71:
- Keep the platform landing page pass-through for `pathname === "/"`
- For `/superadmin` paths: check for `superadmin-token` cookie
- If valid token → pass through
- If no/invalid token → redirect to `/superadmin/login`
- `/superadmin/login` itself is always accessible

**Step 5: Add logout button to superadmin dashboard**

Modify `apps/web/src/app/superadmin/page.tsx`:
- Add a logout button in the header that calls DELETE `/api/superadmin/auth`

**Step 6: Commit**
```
git commit -am "feat(superadmin): add password-based auth gate for /superadmin"
```

---

## Task 2: Create Admin User During Tenant Registration

**Problem:** `/api/saas/register` creates a Tenant but no User — the publisher can't log in.

**Files:**
- Modify: `apps/web/src/app/api/saas/register/route.ts`
- Modify: `apps/web/src/components/saas/landing-page.tsx` (success state)

**Step 1: Modify registration API to create User**

In `apps/web/src/app/api/saas/register/route.ts`:

After `prisma.tenant.create(...)`, add:

```typescript
import { hash } from "bcryptjs";

// Generate a temporary password (8 chars alphanumeric)
const tempPassword = Math.random().toString(36).slice(2, 10);
const passwordHash = await hash(tempPassword, 12);

// Generate a 6-digit user code
const userCode = String(Math.floor(100000 + Math.random() * 900000));

// Create the admin user for this tenant
const adminUser = await prisma.user.create({
  data: {
    email: ownerEmail,
    name: ownerName || "Publisher Admin",
    passwordHash,
    role: "ADMIN",
    tenantId: createdTenant.id,
    userCode,
    phone: ownerPhone || null,
    mustChangePassword: true,  // Force password change on first login
  },
});
```

Update the response to include login credentials:
```typescript
return NextResponse.json({
  success: true,
  message: "Publication onboarded successfully!",
  slug: cleanSlug,
  portalUrl: `https://newslinks.in/${cleanSlug}`,
  adminUrl: `https://newslinks.in/${cleanSlug}/admin/login`,
  credentials: {
    email: ownerEmail,
    tempPassword,
    loginCode: userCode,
  },
  invoiceId: invoice.invoiceNumber,
});
```

**Step 2: Update landing page success state**

In `apps/web/src/components/saas/landing-page.tsx`:
- After successful registration, show the credentials (email + temp password) prominently
- Show the admin login URL (`newslinks.in/{slug}/admin/login`)
- Warn: "Save these credentials — you'll need to change your password on first login"

**Step 3: Commit**
```
git commit -am "feat(saas): create admin user with temp password during tenant registration"
```

---

## Task 3: Add tenantId to JWT and Session

**Problem:** The JWT/session has no `tenantId` — admin queries can't be scoped.

**Files:**
- Modify: `apps/web/src/lib/auth.ts`

**Step 1: Include tenantId in authorize return**

In `auth.ts`, the `authorize` function (line 128):
```typescript
return {
  id: user.id,
  email: user.email,
  name: user.name,
  role: user.role,
  mustChangePassword: user.mustChangePassword,
  kycStatus: user.reporterProfile?.kycStatus ?? null,
  tenantId: user.tenantId,  // ADD THIS
};
```

Also update the `findUnique` select to include `tenantId` (it's already selected since we do `include: { reporterProfile }` without a `select` on user fields).

**Step 2: Propagate tenantId through JWT and session callbacks**

In the `jwt` callback:
```typescript
if (user) {
  token.role = (user as ExtendedUser).role;
  token.id = user.id;
  token.mustChangePassword = (user as ExtendedUser).mustChangePassword;
  token.kycStatus = (user as ExtendedUser).kycStatus;
  token.tenantId = (user as any).tenantId;  // ADD THIS
}
```

In the `session` callback:
```typescript
(session.user as any).tenantId = token.tenantId || null;
```

Update the `ExtendedUser` interface:
```typescript
interface ExtendedUser {
  id: string;
  role: string;
  mustChangePassword: boolean;
  kycStatus: string | null;
  tenantId: string | null;  // ADD THIS
}
```

**Step 3: Commit**
```
git commit -am "feat(auth): propagate tenantId through JWT and session for tenant-scoped admin"
```

---

## Task 4: Tenant-Scoped Admin Content Queries

**Problem:** Admin API routes query ALL content, not just the logged-in user's tenant.

**Files:**
- Modify: `apps/web/src/app/api/content/route.ts` (admin GET/POST)
- Create: `apps/web/src/lib/get-session-tenant.ts` (helper)

**Step 1: Create tenant session helper**

Create `apps/web/src/lib/get-session-tenant.ts`:
```typescript
import { auth } from "@/lib/auth";

/**
 * Returns the authenticated user's tenantId from the session JWT.
 * Throws if not authenticated. Returns null tenantId for platform-level
 * admins (users with no tenantId — the super admin's own editorial staff).
 */
export async function getSessionTenant(): Promise<{
  userId: string;
  tenantId: string | null;
  role: string;
}> {
  const session = await auth();
  if (!session?.user) {
    throw new Error("UNAUTHENTICATED");
  }
  const user = session.user as any;
  return {
    userId: user.id,
    tenantId: user.tenantId || null,
    role: user.role || "REPORTER",
  };
}
```

**Step 2: Add tenantId filter to content API**

In `apps/web/src/app/api/content/route.ts`:
- Import `getSessionTenant`
- In the GET handler (admin list): add `where: { tenantId: session.tenantId }` to the Prisma query
- In the POST handler (create): set `tenantId: session.tenantId` on new content

**Step 3: Apply same pattern to other admin-facing API routes**

Apply the `tenantId` filter to these admin APIs (each adds `getSessionTenant()` and scopes queries):
- `apps/web/src/app/api/categories/route.ts`
- `apps/web/src/app/api/users/route.ts`
- `apps/web/src/app/api/settings/route.ts`
- `apps/web/src/app/api/ads/route.ts`

**Step 4: Commit**
```
git commit -am "feat(admin): scope content, categories, users, settings, and ads queries to tenant"
```

---

## Task 5: Tenant Suspension Enforcement

**Problem:** Suspended tenants can still access their site and admin.

**Files:**
- Modify: `apps/web/src/middleware.ts`

**Step 1: Add suspension check in tenant routing**

In middleware, after resolving `tenantSlug` (line 76), before the rewrite:
```typescript
if (tenantSlug) {
  // Check tenant status (lightweight: use in-memory seed data or cached DB lookup)
  const tenantStatus = await getTenantStatus(tenantSlug);
  if (tenantStatus === "SUSPENDED") {
    return NextResponse.rewrite(new URL("/suspended", origin));
  }
  // ... existing rewrite logic
}
```

Create a small cached helper that checks tenant status from DB with 60s TTL (similar to the existing redirect map pattern).

**Step 2: Commit**
```
git commit -am "feat(tenant): enforce suspension — block public site and admin for SUSPENDED tenants"
```

---

## Task 6: Deploy, Seed, and Verify

**Files:**
- None (operational)

**Step 1: Push to git**
```
git push origin main
```

**Step 2: Pull and rebuild on VPS**
```
ssh root@77.216.135.72 "cd /www/wwwroot/newslinks && git pull origin main && npx prisma generate --schema=packages/db/prisma/schema.prisma && npx prisma db push --schema=packages/db/prisma/schema.prisma && npm --prefix apps/web run build"
```

**Step 3: Restart PM2**
```
ssh root@77.216.135.72 "pm2 restart newslinks"
```

**Step 4: Set SUPERADMIN_PASSWORD in .env on VPS**
```
ssh root@77.216.135.72 "echo 'SUPERADMIN_PASSWORD=YourSecurePassword' >> /www/wwwroot/newslinks/.env"
```

**Step 5: Verify**
- `https://newslinks.in` → landing page with registration
- `https://newslinks.in/superadmin` → redirects to `/superadmin/login`
- `https://newslinks.in/superadmin/login` → password form → after login → dashboard
- Register a test tenant "testnews" → get credentials
- `https://newslinks.in/testnews/admin/login` → login with temp credentials
- Confirm admin only sees testnews content

---

## Verification Checklist

- [ ] `/superadmin` requires password
- [ ] Registration creates Tenant + User + Invoice
- [ ] Registered publisher can log in with temp password
- [ ] Admin session includes `tenantId`
- [ ] Admin content list is scoped to tenant
- [ ] Suspended tenant shows suspension page
- [ ] Platform landing page at `newslinks.in/` still works
- [ ] Existing seed tenants (acps, arjunnews) still work
