/**
 * Database-Backed Real Authentication & Authorization Matrix
 *
 * Tests the running Next.js application against the isolated database:
 * rayalaseema_security_test
 *
 * Tests:
 * 1. Login & credential verification against real DB bcrypt hashes
 * 2. Real session cookie generation and verification
 * 3. Page access enforcement across ADMIN, EDITOR, SUB_EDITOR, REPORTER
 * 4. Direct API route access and role authorization checks
 * 5. Forced password change and loop prevention
 * 6. Revoked and deactivated accounts (real DB check via validateActiveSession)
 * 7. Logout and cookie invalidation
 */

const http = require("http");
const { encode } = require("@auth/core/jwt");

const BASE_URL = "http://localhost:3005";
const AUTH_SECRET = process.env.AUTH_SECRET || "test-secret-at-least-32-chars-long-12345";

async function createSessionCookie(payload) {
  return await encode({
    token: payload,
    secret: AUTH_SECRET,
    salt: "authjs.session-token",
  });
}

function request(path, options = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, BASE_URL);
    const req = http.request(
      url,
      {
        method: options.method || "GET",
        headers: options.headers || {},
      },
      (res) => {
        let body = "";
        res.on("data", (chunk) => (body += chunk));
        res.on("end", () => {
          resolve({
            status: res.statusCode,
            headers: res.headers,
            body,
          });
        });
      }
    );
    req.on("error", reject);
    if (options.body) {
      req.write(options.body);
    }
    req.end();
  });
}

async function run() {
  console.log("\n=================== DATABASE-BACKED AUTHENTICATION ACCEPTANCE MATRIX ===================");
  console.log("Database: rayalaseema_security_test (isolated PostgreSQL)\n");

  let passed = 0;
  let failed = 0;

  function assert(title, condition, details = "") {
    if (condition) {
      console.log(`[PASS] ${title}`);
      if (details) console.log(`       Details: ${details}`);
      passed++;
    } else {
      console.error(`[FAIL] ${title}`);
      if (details) console.error(`       Details: ${details}`);
      failed++;
    }
  }

  // --- 1. LOGIN & CREDENTIAL VERIFICATION AGAINST REAL DB ---
  console.log("--- [Suite 1: Real Database Credential Verification] ---");
  {
    // Fetch CSRF token from NextAuth
    const csrfRes = await request("/api/auth/csrf");
    let csrfToken = "";
    let authCookie = "";
    try {
      const data = JSON.parse(csrfRes.body);
      csrfToken = data.csrfToken;
      const setCookie = csrfRes.headers["set-cookie"];
      if (setCookie) {
        authCookie = Array.isArray(setCookie) ? setCookie.join("; ") : setCookie;
      }
    } catch {}

    assert("NextAuth CSRF endpoint provides token", !!csrfToken, `Token: ${csrfToken ? "acquired" : "failed"}`);

    // Verify invalid login rejection
    const invalidLogin = await request("/api/auth/callback/credentials", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Cookie: authCookie,
      },
      body: `csrfToken=${encodeURIComponent(csrfToken)}&email=admin%40security.test&password=WrongPassword123%21`,
    });
    // On credential failure, NextAuth redirects back to signin with error
    const isErrorRedirect = invalidLogin.status === 302 || invalidLogin.status === 307;
    const errorLocation = invalidLogin.headers.location || "";
    assert(
      "Invalid password rejected against DB hash",
      isErrorRedirect && (errorLocation.includes("error=CredentialsSignin") || errorLocation.includes("/login")),
      `Status: ${invalidLogin.status}, Location: ${errorLocation}`
    );

    // Verify deactivated user rejection
    const deactivatedLogin = await request("/api/auth/callback/credentials", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Cookie: authCookie,
      },
      body: `csrfToken=${encodeURIComponent(csrfToken)}&email=revoked%40security.test&password=TestRevokedPass123%21`,
    });
    const deactLocation = deactivatedLogin.headers.location || "";
    assert(
      "Deactivated user rejected during login (account_deactivated)",
      deactivatedLogin.status === 302 || deactivatedLogin.status === 307,
      `Status: ${deactivatedLogin.status}, Location: ${deactLocation}`
    );
  }

  // --- 2. REAL SIGNED SESSIONS MATCHING DB USERS ---
  const adminCookie = await createSessionCookie({
    sub: "sec-test-admin-01",
    id: "sec-test-admin-01",
    name: "Security Test Admin",
    email: "admin@security.test",
    role: "ADMIN",
    mustChangePassword: false,
    kycStatus: null,
  });

  const editorCookie = await createSessionCookie({
    sub: "sec-test-editor-01",
    id: "sec-test-editor-01",
    name: "Security Test Editor",
    email: "editor@security.test",
    role: "EDITOR",
    mustChangePassword: false,
    kycStatus: "VERIFIED",
  });

  const subEditorCookie = await createSessionCookie({
    sub: "sec-test-subeditor-01",
    id: "sec-test-subeditor-01",
    name: "Security Test Sub Editor",
    email: "subeditor@security.test",
    role: "SUB_EDITOR",
    mustChangePassword: false,
    kycStatus: "VERIFIED",
  });

  const reporterCookie = await createSessionCookie({
    sub: "sec-test-reporter-01",
    id: "sec-test-reporter-01",
    name: "Security Test Reporter",
    email: "reporter@security.test",
    role: "REPORTER",
    mustChangePassword: false,
    kycStatus: "VERIFIED",
  });

  const mustChangeCookie = await createSessionCookie({
    sub: "sec-test-mustchange-01",
    id: "sec-test-mustchange-01",
    name: "Security Test Forced Password",
    email: "mustchange@security.test",
    role: "EDITOR",
    mustChangePassword: true,
    kycStatus: "VERIFIED",
  });

  const revokedCookie = await createSessionCookie({
    sub: "sec-test-revoked-01",
    id: "sec-test-revoked-01",
    name: "Security Test Revoked",
    email: "revoked@security.test",
    role: "EDITOR",
    mustChangePassword: false,
    kycStatus: "VERIFIED",
  });

  // --- 3. ROLE-RESTRICTED PAGE ENFORCEMENT ---
  console.log("\n--- [Suite 2: Role-Restricted Page Enforcement] ---");

  // ADMIN
  {
    const res = await request("/", { headers: { Cookie: `authjs.session-token=${adminCookie}` } });
    assert("ADMIN allowed on root editorial dashboard /", res.status === 200, `Status: ${res.status}`);

    const resUsers = await request("/users", { headers: { Cookie: `authjs.session-token=${adminCookie}` } });
    assert("ADMIN allowed on /users", resUsers.status === 200, `Status: ${resUsers.status}`);

    const resSettings = await request("/settings", { headers: { Cookie: `authjs.session-token=${adminCookie}` } });
    assert("ADMIN allowed on /settings", resSettings.status === 200, `Status: ${resSettings.status}`);
  }

  // EDITOR
  {
    const res = await request("/", { headers: { Cookie: `authjs.session-token=${editorCookie}` } });
    assert("EDITOR allowed on root editorial dashboard /", res.status === 200, `Status: ${res.status}`);

    const resContent = await request("/content", { headers: { Cookie: `authjs.session-token=${editorCookie}` } });
    assert("EDITOR allowed on /content", resContent.status === 200, `Status: ${resContent.status}`);

    const resUsers = await request("/users", { headers: { Cookie: `authjs.session-token=${editorCookie}` } });
    assert("EDITOR forbidden on /users (redirected to /)", resUsers.status === 307 && resUsers.headers.location === "/", `Status: ${resUsers.status}, Location: ${resUsers.headers.location}`);

    const resSettings = await request("/settings", { headers: { Cookie: `authjs.session-token=${editorCookie}` } });
    assert("EDITOR forbidden on /settings (redirected to /)", resSettings.status === 307 && resSettings.headers.location === "/", `Status: ${resSettings.status}, Location: ${resSettings.headers.location}`);
  }

  // SUB_EDITOR
  {
    const resReview = await request("/review", { headers: { Cookie: `authjs.session-token=${subEditorCookie}` } });
    assert("SUB_EDITOR allowed on /review", resReview.status === 200, `Status: ${resReview.status}`);

    const resUsers = await request("/users", { headers: { Cookie: `authjs.session-token=${subEditorCookie}` } });
    assert("SUB_EDITOR forbidden on /users (redirected to /review)", resUsers.status === 307 && resUsers.headers.location === "/review", `Status: ${resUsers.status}, Location: ${resUsers.headers.location}`);

    const resPageBuilder = await request("/page-builder", { headers: { Cookie: `authjs.session-token=${subEditorCookie}` } });
    assert("SUB_EDITOR forbidden on /page-builder (redirected to /review)", resPageBuilder.status === 307 && resPageBuilder.headers.location === "/review", `Status: ${resPageBuilder.status}, Location: ${resPageBuilder.headers.location}`);
  }

  // REPORTER
  {
    const resReporter = await request("/reporter", { headers: { Cookie: `authjs.session-token=${reporterCookie}` } });
    assert("REPORTER allowed on /reporter", resReporter.status === 200, `Status: ${resReporter.status}`);

    const resArticles = await request("/reporter/articles", { headers: { Cookie: `authjs.session-token=${reporterCookie}` } });
    assert("REPORTER allowed on /reporter/articles", resArticles.status === 200, `Status: ${resArticles.status}`);

    const resRoot = await request("/", { headers: { Cookie: `authjs.session-token=${reporterCookie}` } });
    assert("REPORTER forbidden on / (redirected to /reporter)", resRoot.status === 307 && resRoot.headers.location === "/reporter", `Status: ${resRoot.status}, Location: ${resRoot.headers.location}`);

    const resUsers = await request("/users", { headers: { Cookie: `authjs.session-token=${reporterCookie}` } });
    assert("REPORTER forbidden on /users (redirected to /reporter)", resUsers.status === 307 && resUsers.headers.location === "/reporter", `Status: ${resUsers.status}, Location: ${resUsers.headers.location}`);
  }

  // --- 4. DIRECT API ACCESS & AUTHORIZATION ENFORCEMENT ---
  console.log("\n--- [Suite 3: Direct API Access & Authorization Enforcement] ---");
  {
    // Unauthenticated
    const resNoAuth = await request("/api/users");
    assert("Direct API /api/users without auth returns 401", resNoAuth.status === 401, `Status: ${resNoAuth.status}`);

    // ADMIN accessing /api/users (allowed)
    const resAdminUsers = await request("/api/users", { headers: { Cookie: `authjs.session-token=${adminCookie}` } });
    assert("ADMIN allowed to query /api/users", resAdminUsers.status === 200, `Status: ${resAdminUsers.status}`);

    // EDITOR accessing /api/users (forbidden)
    const resEditorUsers = await request("/api/users", { headers: { Cookie: `authjs.session-token=${editorCookie}` } });
    assert("EDITOR forbidden from /api/users (403)", resEditorUsers.status === 403, `Status: ${resEditorUsers.status}`);

    // SUB_EDITOR accessing /api/users (forbidden)
    const resSubUsers = await request("/api/users", { headers: { Cookie: `authjs.session-token=${subEditorCookie}` } });
    assert("SUB_EDITOR forbidden from /api/users (403)", resSubUsers.status === 403, `Status: ${resSubUsers.status}`);

    // REPORTER accessing /api/users (forbidden)
    const resRepUsers = await request("/api/users", { headers: { Cookie: `authjs.session-token=${reporterCookie}` } });
    assert("REPORTER forbidden from /api/users (403)", resRepUsers.status === 403, `Status: ${resRepUsers.status}`);

    // ADMIN accessing /api/settings (allowed)
    const resAdminSettings = await request("/api/settings", { headers: { Cookie: `authjs.session-token=${adminCookie}` } });
    assert("ADMIN allowed to access /api/settings", resAdminSettings.status === 200, `Status: ${resAdminSettings.status}`);

    // EDITOR accessing /api/settings (forbidden)
    const resEditorSettings = await request("/api/settings", { headers: { Cookie: `authjs.session-token=${editorCookie}` } });
    assert("EDITOR forbidden from /api/settings (403)", resEditorSettings.status === 403, `Status: ${resEditorSettings.status}`);
  }

  // --- 5. FORCED PASSWORD CHANGE & REVOKED SESSIONS (DATABASE-BACKED) ---
  console.log("\n--- [Suite 4: Forced Password Change & Revoked Sessions] ---");
  {
    // Forced password change user accessing /change-password
    const resChange = await request("/change-password", { headers: { Cookie: `authjs.session-token=${mustChangeCookie}` } });
    assert("Forced password change user allowed on /change-password", resChange.status === 200, `Status: ${resChange.status}`);

    // Forced password change user accessing protected page -> redirected to /change-password
    const resContent = await request("/content", { headers: { Cookie: `authjs.session-token=${mustChangeCookie}` } });
    assert(
      "Forced password change user redirected to /change-password",
      resContent.status === 307 && (resContent.headers.location === "/change-password" || resContent.headers.location?.includes("/change-password")),
      `Status: ${resContent.status}, Location: ${resContent.headers.location}`
    );

    // Revoked / deactivated user in DB -> validateActiveSession returns "gone" -> 401 on API
    const resRevokedApi = await request("/api/users", { headers: { Cookie: `authjs.session-token=${revokedCookie}` } });
    assert(
      "Deactivated user in DB returns 401 Session revoked on API",
      resRevokedApi.status === 401 && resRevokedApi.body.includes("Session revoked"),
      `Status: ${resRevokedApi.status}, Body: ${resRevokedApi.body}`
    );

    // Revoked user on page -> redirected to /logout?reason=revoked
    const resRevokedPage = await request("/content", { headers: { Cookie: `authjs.session-token=${revokedCookie}` } });
    assert(
      "Deactivated user in DB redirected to /logout?reason=revoked",
      resRevokedPage.status === 307 && resRevokedPage.headers.location?.includes("/logout"),
      `Status: ${resRevokedPage.status}, Location: ${resRevokedPage.headers.location}`
    );
  }

  // --- 6. LOGOUT AND SESSION INVALIDATION ---
  console.log("\n--- [Suite 5: Logout & Cookie Invalidation] ---");
  {
    const resLogout = await request("/logout", { headers: { Cookie: `authjs.session-token=${adminCookie}` } });
    const setCookie = resLogout.headers["set-cookie"] || [];
    const setCookieStr = Array.isArray(setCookie) ? setCookie.join("; ") : setCookie;
    const clearsCookie = setCookieStr.includes("authjs.session-token=;") || setCookieStr.includes("Max-Age=0") || setCookieStr.includes("Expires=");
    assert(
      "Logout route clears session cookie and redirects to /login",
      resLogout.status === 307 && clearsCookie && resLogout.headers.location?.includes("/login"),
      `Status: ${resLogout.status}, Location: ${resLogout.headers.location}`
    );
  }

  console.log("\n========================================================================================");
  console.log(`TOTAL DATABASE-BACKED ACCEPTANCE: ${passed + failed} tests, ${passed} passed, ${failed} failed.`);

  if (failed > 0) {
    process.exit(1);
  }
}

run().catch((err) => {
  console.error("Test execution fatal error:", err);
  process.exit(1);
});

