// Runtime HTTP Verification Script for Next.js 16 Admin App
// Connects to local test instance on http://localhost:3005

async function main() {
  const base = "http://localhost:3005";
  const results = [];

  async function check(name, fn) {
    try {
      const res = await fn();
      results.push({ name, pass: res.pass, details: res.details });
    } catch (err) {
      results.push({ name, pass: false, details: `Exception: ${err.message}` });
    }
  }

  // 1. Unauthenticated root request / -> must 307 redirect to /login
  await check("Unauthenticated / redirects to /login", async () => {
    const res = await fetch(`${base}/`, { redirect: "manual" });
    const location = res.headers.get("location") || "";
    const proxyHeader = res.headers.get("x-admin-proxy") || "";
    const pass = res.status === 307 && location.includes("/login") && proxyHeader === "v16-active";
    return { pass, details: `Status ${res.status}, Location: ${location}, ProxyHeader: ${proxyHeader}` };
  });

  // 2. Unauthenticated /users -> must 307 redirect to /login
  await check("Unauthenticated /users redirects to /login", async () => {
    const res = await fetch(`${base}/users`, { redirect: "manual" });
    const location = res.headers.get("location") || "";
    const proxyHeader = res.headers.get("x-admin-proxy") || "";
    const pass = res.status === 307 && location.includes("/login") && proxyHeader === "v16-active";
    return { pass, details: `Status ${res.status}, Location: ${location}, ProxyHeader: ${proxyHeader}` };
  });

  // 3. Unauthenticated /content -> must 307 redirect to /login
  await check("Unauthenticated /content redirects to /login", async () => {
    const res = await fetch(`${base}/content`, { redirect: "manual" });
    const location = res.headers.get("location") || "";
    const pass = res.status === 307 && location.includes("/login");
    return { pass, details: `Status ${res.status}, Location: ${location}` };
  });

  // 4. Public route /login -> returns 200 OK
  await check("Public route /login returns 200", async () => {
    const res = await fetch(`${base}/login`);
    const pass = res.status === 200;
    return { pass, details: `Status ${res.status}` };
  });

  // 5. Public route /logout -> redirects cleanly to /login with reason
  await check("Public route /logout clears cookies and redirects to /login", async () => {
    const res = await fetch(`${base}/logout?reason=revoked`, { redirect: "manual" });
    const location = res.headers.get("location") || "";
    const pass = res.status === 307 && location.includes("/login?reason=revoked");
    return { pass, details: `Status ${res.status}, Location: ${location}` };
  });

  // 6. Direct API access without session -> protected API routes return 401
  await check("Direct API call /api/users without session returns 401", async () => {
    const res = await fetch(`${base}/api/users`);
    const pass = res.status === 401;
    const body = await res.json().catch(() => ({}));
    return { pass, details: `Status ${res.status}, Body: ${JSON.stringify(body)}` };
  });

  await check("Direct API call /api/content without session returns 401", async () => {
    const res = await fetch(`${base}/api/content`);
    const pass = res.status === 401;
    const body = await res.json().catch(() => ({}));
    return { pass, details: `Status ${res.status}, Body: ${JSON.stringify(body)}` };
  });

  await check("Direct API call /api/settings without session returns 401", async () => {
    const res = await fetch(`${base}/api/settings`);
    const pass = res.status === 401;
    return { pass, details: `Status ${res.status}` };
  });

  // 7. CSRF rejection: cross-origin mutating POST with session cookie
  await check("Cross-origin mutating POST with session cookie is blocked with 403", async () => {
    const res = await fetch(`${base}/api/users`, {
      method: "POST",
      headers: {
        host: "localhost:3005",
        origin: "https://evil-attacker.com",
        cookie: "authjs.session-token=mock-token",
        "content-type": "application/json",
      },
      body: JSON.stringify({ name: "hacker" }),
    });
    const pass = res.status === 403;
    const body = await res.json().catch(() => ({}));
    return { pass, details: `Status ${res.status}, Body: ${JSON.stringify(body)}` };
  });

  // 8. CSRF missing Origin/Referer on cookie mutating request is blocked with 403
  await check("Cookie mutating POST with missing Origin/Referer is blocked with 403", async () => {
    const res = await fetch(`${base}/api/users`, {
      method: "POST",
      headers: {
        host: "localhost:3005",
        cookie: "authjs.session-token=mock-token",
        "content-type": "application/json",
      },
      body: JSON.stringify({ name: "hacker" }),
    });
    const pass = res.status === 403;
    const body = await res.json().catch(() => ({}));
    return { pass, details: `Status ${res.status}, Body: ${JSON.stringify(body)}` };
  });

  // 9. Public upload registration rate limiting
  await check("Upload registration rate limit triggers 429 after 10 requests", async () => {
    let triggered429 = false;
    for (let i = 0; i < 12; i++) {
      const form = new FormData();
      form.append("file", new Blob(["not-an-image"], { type: "image/jpeg" }), "test.jpg");
      const res = await fetch(`${base}/api/upload/register`, {
        method: "POST",
        headers: { "x-forwarded-for": "203.0.113.195" },
        body: form,
      });
      if (res.status === 429) {
        triggered429 = true;
        break;
      }
    }
    return { pass: triggered429, details: `Rate limit triggered: ${triggered429}` };
  });

  // 10. Public upload corrupted/spoofed content rejection
  await check("Upload registration rejects corrupted payload claiming to be image", async () => {
    const form = new FormData();
    form.append("file", new Blob(["<?php echo 'malicious'; ?>"], { type: "image/jpeg" }), "payload.php");
    const res = await fetch(`${base}/api/upload/register`, {
      method: "POST",
      headers: { "x-forwarded-for": "203.0.113.196" },
      body: form,
    });
    const body = await res.json().catch(() => ({}));
    const pass = res.status === 400 && body.error?.includes("signature");
    return { pass, details: `Status ${res.status}, Body: ${JSON.stringify(body)}` };
  });

  // Print results
  console.log("\n=================== RUNTIME HTTP VERIFICATION RESULTS ===================");
  let allPassed = true;
  for (const r of results) {
    const mark = r.pass ? "[PASS]" : "[FAIL]";
    console.log(`${mark} ${r.name}`);
    console.log(`       Details: ${r.details}`);
    if (!r.pass) allPassed = false;
  }
  console.log("=========================================================================");
  console.log(`TOTAL: ${results.length} tests, ${results.filter(r => r.pass).length} passed, ${results.filter(r => !r.pass).length} failed.\n`);
  process.exit(allPassed ? 0 : 1);
}

main();

