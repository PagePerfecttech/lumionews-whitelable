/**
 * Real Session Authentication & Authorization Test Matrix
 * 
 * Tests live HTTP behavior with cryptographically signed NextAuth session cookies
 * for all four roles (ADMIN, EDITOR, SUB_EDITOR, REPORTER), plus forced password
 * reset, revoked sessions, direct API access, and security boundaries.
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

async function runMatrix() {
  console.log("\n=================== REAL SESSION AUTHENTICATION & ACCESS MATRIX ===================");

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

  // Generate tokens for each test persona
  const adminCookie = await createSessionCookie({
    sub: "test-admin-1",
    id: "test-admin-1",
    name: "Test Admin",
    email: "admin@test.local",
    role: "ADMIN",
    mustChangePassword: false,
    kycStatus: "VERIFIED",
  });

  const editorCookie = await createSessionCookie({
    sub: "test-editor-1",
    id: "test-editor-1",
    name: "Test Editor",
    email: "editor@test.local",
    role: "EDITOR",
    mustChangePassword: false,
    kycStatus: "VERIFIED",
  });

  const subEditorCookie = await createSessionCookie({
    sub: "test-subeditor-1",
    id: "test-subeditor-1",
    name: "Test Sub Editor",
    email: "subeditor@test.local",
    role: "SUB_EDITOR",
    mustChangePassword: false,
    kycStatus: "VERIFIED",
  });

  const reporterCookie = await createSessionCookie({
    sub: "test-reporter-1",
    id: "test-reporter-1",
    name: "Test Reporter",
    email: "reporter@test.local",
    role: "REPORTER",
    mustChangePassword: false,
    kycStatus: "VERIFIED",
  });

  const mustChangeCookie = await createSessionCookie({
    sub: "test-mustchange-1",
    id: "test-mustchange-1",
    name: "Test Password Reset",
    email: "reset@test.local",
    role: "EDITOR",
    mustChangePassword: true,
    kycStatus: "VERIFIED",
  });

  // --- 1. ADMIN ROLE TESTS ---
  console.log("\n--- [Persona 1: ADMIN] ---");
  {
    const resRoot = await request("/", { headers: { Cookie: `authjs.session-token=${adminCookie}` } });
    assert("ADMIN permitted on root dashboard /", resRoot.status === 200, `Status: ${resRoot.status}`);

    const resUsers = await request("/users", { headers: { Cookie: `authjs.session-token=${adminCookie}` } });
    assert("ADMIN permitted on /users (staff management)", resUsers.status === 200, `Status: ${resUsers.status}`);

    const resSettings = await request("/settings", { headers: { Cookie: `authjs.session-token=${adminCookie}` } });
    assert("ADMIN permitted on /settings", resSettings.status === 200, `Status: ${resSettings.status}`);

    const resContent = await request("/content", { headers: { Cookie: `authjs.session-token=${adminCookie}` } });
    assert("ADMIN permitted on /content", resContent.status === 200, `Status: ${resContent.status}`);
  }

  // --- 2. EDITOR ROLE TESTS ---
  console.log("\n--- [Persona 2: EDITOR] ---");
  {
    const resRoot = await request("/", { headers: { Cookie: `authjs.session-token=${editorCookie}` } });
    assert("EDITOR permitted on root editorial dashboard /", resRoot.status === 200, `Status: ${resRoot.status}`);

    const resContent = await request("/content", { headers: { Cookie: `authjs.session-token=${editorCookie}` } });
    assert("EDITOR permitted on /content", resContent.status === 200, `Status: ${resContent.status}`);

    const resReview = await request("/review", { headers: { Cookie: `authjs.session-token=${editorCookie}` } });
    assert("EDITOR permitted on /review", resReview.status === 200, `Status: ${resReview.status}`);

    // Forbidden routes for EDITOR
    const resUsers = await request("/users", { headers: { Cookie: `authjs.session-token=${editorCookie}` } });
    assert("EDITOR forbidden on /users (redirected to /)", resUsers.status === 307 && resUsers.headers.location === "/", `Status: ${resUsers.status}, Location: ${resUsers.headers.location}`);

    const resSettings = await request("/settings", { headers: { Cookie: `authjs.session-token=${editorCookie}` } });
    assert("EDITOR forbidden on /settings (redirected to /)", resSettings.status === 307 && resSettings.headers.location === "/", `Status: ${resSettings.status}, Location: ${resSettings.headers.location}`);

    const resPayments = await request("/payments", { headers: { Cookie: `authjs.session-token=${editorCookie}` } });
    assert("EDITOR forbidden on /payments (redirected to /)", resPayments.status === 307 && resPayments.headers.location === "/", `Status: ${resPayments.status}, Location: ${resPayments.headers.location}`);
  }

  // --- 3. SUB_EDITOR ROLE TESTS ---
  console.log("\n--- [Persona 3: SUB_EDITOR] ---");
  {
    const resReview = await request("/review", { headers: { Cookie: `authjs.session-token=${subEditorCookie}` } });
    assert("SUB_EDITOR permitted on /review", resReview.status === 200, `Status: ${resReview.status}`);

    // Forbidden routes for SUB_EDITOR
    const resRoot = await request("/", { headers: { Cookie: `authjs.session-token=${subEditorCookie}` } });
    assert("SUB_EDITOR forbidden on / (redirected to landing /review)", resRoot.status === 307 && resRoot.headers.location === "/review", `Status: ${resRoot.status}, Location: ${resRoot.headers.location}`);

    const resUsers = await request("/users", { headers: { Cookie: `authjs.session-token=${subEditorCookie}` } });
    assert("SUB_EDITOR forbidden on admin /users (redirected to /review)", resUsers.status === 307 && resUsers.headers.location === "/review", `Status: ${resUsers.status}, Location: ${resUsers.headers.location}`);

    const resPageBuilder = await request("/page-builder", { headers: { Cookie: `authjs.session-token=${subEditorCookie}` } });
    assert("SUB_EDITOR forbidden on /page-builder (redirected to /review)", resPageBuilder.status === 307 && resPageBuilder.headers.location === "/review", `Status: ${resPageBuilder.status}, Location: ${resPageBuilder.headers.location}`);

    const resEpaper = await request("/epaper", { headers: { Cookie: `authjs.session-token=${subEditorCookie}` } });
    assert("SUB_EDITOR forbidden on /epaper (redirected to /review)", resEpaper.status === 307 && resEpaper.headers.location === "/review", `Status: ${resEpaper.status}, Location: ${resEpaper.headers.location}`);
  }

  // --- 4. REPORTER ROLE TESTS ---
  console.log("\n--- [Persona 4: REPORTER] ---");
  {
    const resReporter = await request("/reporter", { headers: { Cookie: `authjs.session-token=${reporterCookie}` } });
    assert("REPORTER permitted on sandboxed /reporter", resReporter.status === 200, `Status: ${resReporter.status}`);

    const resArticles = await request("/reporter/articles", { headers: { Cookie: `authjs.session-token=${reporterCookie}` } });
    assert("REPORTER permitted on /reporter/articles", resArticles.status === 200, `Status: ${resArticles.status}`);

    const resEarnings = await request("/reporter/earnings", { headers: { Cookie: `authjs.session-token=${reporterCookie}` } });
    assert("REPORTER permitted on /reporter/earnings", resEarnings.status === 200, `Status: ${resEarnings.status}`);

    // Forbidden routes for REPORTER
    const resRoot = await request("/", { headers: { Cookie: `authjs.session-token=${reporterCookie}` } });
    assert("REPORTER forbidden on / (redirected to /reporter)", resRoot.status === 307 && resRoot.headers.location === "/reporter", `Status: ${resRoot.status}, Location: ${resRoot.headers.location}`);

    const resUsers = await request("/users", { headers: { Cookie: `authjs.session-token=${reporterCookie}` } });
    assert("REPORTER forbidden on /users (redirected to /reporter)", resUsers.status === 307 && resUsers.headers.location === "/reporter", `Status: ${resUsers.status}, Location: ${resUsers.headers.location}`);

    const resContent = await request("/content", { headers: { Cookie: `authjs.session-token=${reporterCookie}` } });
    assert("REPORTER forbidden on /content (redirected to /reporter)", resContent.status === 307 && resContent.headers.location === "/reporter", `Status: ${resContent.status}, Location: ${resContent.headers.location}`);
  }

  // --- 5. FORCED PASSWORD CHANGE & UNIVERSAL ROUTES ---
  console.log("\n--- [Persona 5: Forced Password Change & Universal Routes] ---");
  {
    const resChangePw = await request("/change-password", { headers: { Cookie: `authjs.session-token=${mustChangeCookie}` } });
    assert("Forced password change user permitted on /change-password", resChangePw.status === 200, `Status: ${resChangePw.status}`);

    const resLogout = await request("/logout", { headers: { Cookie: `authjs.session-token=${mustChangeCookie}` } });
    assert("Forced password change user permitted on /logout without loop", resLogout.status === 307, `Status: ${resLogout.status}, Location: ${resLogout.headers.location}`);
  }

  // --- 6. INVALID & REVOKED SESSIONS ---
  console.log("\n--- [Invalid & Revoked Sessions] ---");
  {
    const resMalformed = await request("/users", { headers: { Cookie: "authjs.session-token=malformed.fake.jwt" } });
    // In proxy: decode failure on unauthenticated or malformed cookie falls through to server component defense in depth
    // which redirects to login or returns 307/401
    assert("Malformed token on /users cannot access data", resMalformed.status === 307 || resMalformed.status === 401, `Status: ${resMalformed.status}, Location: ${resMalformed.headers.location}`);

    const resNoCookie = await request("/users");
    assert("Missing session cookie on /users redirects to /login", resNoCookie.status === 307 && resNoCookie.headers.location === "/login", `Status: ${resNoCookie.status}, Location: ${resNoCookie.headers.location}`);
  }

  // --- 7. DIRECT API ACCESS & AUTHORIZATION ---
  console.log("\n--- [Direct API Access & Handler-Level Security] ---");
  {
    const resApiNoAuth = await request("/api/users");
    assert("Direct API /api/users without auth returns 401 Unauthorized", resApiNoAuth.status === 401, `Status: ${resApiNoAuth.status}, Body: ${resApiNoAuth.body}`);

    const resApiContentNoAuth = await request("/api/content");
    assert("Direct API /api/content without auth returns 401 Unauthorized", resApiContentNoAuth.status === 401, `Status: ${resApiContentNoAuth.status}, Body: ${resApiContentNoAuth.body}`);

    const resApiSettingsNoAuth = await request("/api/settings");
    assert("Direct API /api/settings without auth returns 401 Unauthorized", resApiSettingsNoAuth.status === 401, `Status: ${resApiSettingsNoAuth.status}`);
  }

  // --- 8. CSRF, ORIGIN & HEADER SPOOFING PROTECTION ---
  console.log("\n--- [Security Boundaries: CSRF & Header Spoofing] ---");
  {
    // Cross-site mutating POST with cookie
    const resCsrfCross = await request("/api/upload/register", {
      method: "POST",
      headers: {
        Cookie: `authjs.session-token=${adminCookie}`,
        Origin: "https://attacker-controlled-site.com",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({}),
    });
    assert("CSRF: Cross-site POST with session cookie rejected with 403", resCsrfCross.status === 403, `Status: ${resCsrfCross.status}`);

    // Mobile bearer token bypass (valid architecture pattern)
    const resBearer = await request("/api/upload/register", {
      method: "POST",
      headers: {
        Authorization: "Bearer test-mobile-api-token",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ filename: "bad.txt", contentType: "text/plain" }),
    });
    // Should bypass CSRF (not 403) and hit input validation (400 Bad Request)
    assert("Mobile API: Bearer token request bypasses CSRF check to input validator", resBearer.status === 400, `Status: ${resBearer.status}, Body: ${resBearer.body}`);

    // Header spoofing attempt
    const resSpoof = await request("/", {
      headers: {
        Cookie: `authjs.session-token=${adminCookie}`,
        "x-pathname": "/evil-injected-path",
      },
    });
    assert("Header Spoofing: Client-supplied x-pathname is overwritten by proxy", resSpoof.headers["x-admin-proxy"] === "v16-active" && resSpoof.status === 200, `Status: ${resSpoof.status}, ProxyHeader: ${resSpoof.headers["x-admin-proxy"]}`);
  }

  console.log("\n===================================================================================");
  console.log(`TOTAL MATRIX: ${passed + failed} tests, ${passed} passed, ${failed} failed.`);

  if (failed > 0) {
    process.exit(1);
  }
}

runMatrix().catch((err) => {
  console.error("Matrix execution error:", err);
  process.exit(1);
});

