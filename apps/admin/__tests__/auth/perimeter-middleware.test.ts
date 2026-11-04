import "./mock-next";
import { describe, test, expect } from "bun:test";
import { MockNextRequest } from "./mock-next";
import { proxy } from "../../src/proxy";

describe("Next.js 16 Admin Canonical Proxy Interceptor", () => {
  test("allows /login without session cookie", async () => {
    const req = new MockNextRequest("http://localhost:3001/login");
    const res = await proxy(req as any);
    expect(res.status).toBe(200);
    expect(res.headers.get("x-pathname")).toBe("/login");
    expect(res.headers.get("x-admin-proxy")).toBe("v16-active");
  });

  test("allows /logout without session cookie", async () => {
    const req = new MockNextRequest("http://localhost:3001/logout");
    const res = await proxy(req as any);
    expect(res.status).toBe(200);
    expect(res.headers.get("x-pathname")).toBe("/logout");
  });

  test("safely overwrites forged client-supplied x-pathname header", async () => {
    const req = new MockNextRequest("http://localhost:3001/login", {
      headers: { "x-pathname": "/forged/internal/route" },
    });
    const res = await proxy(req as any);
    expect(res.headers.get("x-pathname")).toBe("/login");
  });

  test("allows static assets and logos without session", async () => {
    const staticPaths = [
      "/favicon.ico",
      "/logo.png",
      "/logo-inverse.png",
      "/logo-horizontal-red.webp",
      "/logo-horizontal-white.webp",
      "/_next/static/chunks/main.js",
      "/uploads/article-1.jpg",
    ];
    for (const p of staticPaths) {
      const req = new MockNextRequest(`http://localhost:3001${p}`);
      const res = await proxy(req as any);
      expect(res.status).toBe(200);
    }
  });

  test("allows /api/ routes to pass through to handler-level security", async () => {
    const req = new MockNextRequest("http://localhost:3001/api/health", { method: "GET" });
    const res = await proxy(req as any);
    expect(res.status).toBe(200);
  });

  test("redirects unauthenticated visitor requesting / to /login", async () => {
    const req = new MockNextRequest("http://localhost:3001/");
    const res = await proxy(req as any);
    expect(res.status).toBe(307);
    const location = res.headers.get("location");
    expect(location).toContain("/login");
  });

  test("redirects unauthenticated visitor requesting /users to /login", async () => {
    const req = new MockNextRequest("http://localhost:3001/users");
    const res = await proxy(req as any);
    expect(res.status).toBe(307);
    const location = res.headers.get("location");
    expect(location).toContain("/login");
  });

  test("redirects unauthenticated visitor requesting /content to /login", async () => {
    const req = new MockNextRequest("http://localhost:3001/content");
    const res = await proxy(req as any);
    expect(res.status).toBe(307);
    const location = res.headers.get("location");
    expect(location).toContain("/login");
  });

  test("recognizes authjs.session-token cookie as active session", async () => {
    const req = new MockNextRequest("http://localhost:3001/", {
      headers: {
        cookie: "authjs.session-token=mock-token",
      },
    });
    const res = await proxy(req as any);
    expect(res.status).toBe(200);
  });

  test("recognizes __Secure-authjs.session-token cookie as active session in prod", async () => {
    const req = new MockNextRequest("http://localhost:3001/content", {
      headers: {
        cookie: "__Secure-authjs.session-token=mock-token",
      },
    });
    const res = await proxy(req as any);
    expect(res.status).toBe(200);
  });

  test("recognizes legacy next-auth.session-token cookie", async () => {
    const req = new MockNextRequest("http://localhost:3001/settings", {
      headers: {
        cookie: "next-auth.session-token=mock-token",
      },
    });
    const res = await proxy(req as any);
    expect(res.status).toBe(200);
  });
});
