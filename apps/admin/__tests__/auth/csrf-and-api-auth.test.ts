import "./mock-next";
import { describe, test, expect } from "bun:test";
import { validateCsrf } from "../../src/lib/csrf";
import { MockNextRequest } from "./mock-next";

describe("CSRF Protection & Origin Validation", () => {
  const host = "admin.rayalaseemanews.com";

  test("GET requests always pass without CSRF check", () => {
    const req = new MockNextRequest(`http://${host}/api/users`, {
      method: "GET",
      headers: { host, cookie: "authjs.session-token=valid-token" },
    });
    expect(validateCsrf(req as any)).toBeNull();
  });

  test("Mutating POST with matching Origin passes", () => {
    const req = new MockNextRequest(`http://${host}/api/users`, {
      method: "POST",
      headers: {
        host,
        origin: `https://${host}`,
        cookie: "authjs.session-token=valid-token",
      },
    });
    expect(validateCsrf(req as any)).toBeNull();
  });

  test("Mutating POST with mismatched cross-site Origin is blocked (403)", () => {
    const req = new MockNextRequest(`http://${host}/api/users`, {
      method: "POST",
      headers: {
        host,
        origin: "https://evil-attacker.com",
        cookie: "authjs.session-token=valid-token",
      },
    });
    const blocked = validateCsrf(req as any);
    expect(blocked).not.toBeNull();
    expect(blocked?.status).toBe(403);
  });

  test("Mutating POST with no Origin but matching Referer passes", () => {
    const req = new MockNextRequest(`http://${host}/api/users`, {
      method: "POST",
      headers: {
        host,
        referer: `https://${host}/users/new`,
        cookie: "authjs.session-token=valid-token",
      },
    });
    expect(validateCsrf(req as any)).toBeNull();
  });

  test("Mutating POST with no Origin and no Referer on cookie request is blocked (403)", () => {
    const req = new MockNextRequest(`http://${host}/api/users`, {
      method: "POST",
      headers: {
        host,
        cookie: "authjs.session-token=valid-token",
      },
    });
    const blocked = validateCsrf(req as any);
    expect(blocked).not.toBeNull();
    expect(blocked?.status).toBe(403);
  });

  test("Mutating POST with bearer auth and NO cookies bypasses CSRF", () => {
    const req = new MockNextRequest(`http://${host}/api/reporter/upload`, {
      method: "POST",
      headers: {
        host,
        authorization: "Bearer reporter-token-xyz",
      },
    });
    expect(validateCsrf(req as any)).toBeNull();
  });

  test("Exempt path /api/auth/ bypasses CSRF check", () => {
    const req = new MockNextRequest(`http://${host}/api/auth/callback/credentials`, {
      method: "POST",
      headers: { host, cookie: "authjs.session-token=valid-token" },
    });
    expect(validateCsrf(req as any)).toBeNull();
  });

  test("Mutating POST with spoofed arbitrary Host header is blocked even if Origin matches (403)", () => {
    const maliciousHost = "evil-injected-host.com";
    const req = new MockNextRequest(`http://${maliciousHost}/api/users`, {
      method: "POST",
      headers: {
        host: maliciousHost,
        origin: `https://${maliciousHost}`,
        cookie: "authjs.session-token=valid-token",
      },
    });
    const blocked = validateCsrf(req as any);
    expect(blocked).not.toBeNull();
    expect(blocked?.status).toBe(403);
  });

  test("Mutating POST with untrusted Origin is blocked even if Host is trusted (403)", () => {
    const req = new MockNextRequest(`http://${host}/api/users`, {
      method: "POST",
      headers: {
        host,
        origin: "https://phishing-site.org",
        cookie: "authjs.session-token=valid-token",
      },
    });
    const blocked = validateCsrf(req as any);
    expect(blocked).not.toBeNull();
    expect(blocked?.status).toBe(403);
  });
});

