import "./mock-next";
import { describe, test, expect } from "bun:test";
import { MockNextRequest } from "./mock-next";
import { proxy } from "../../src/proxy";
import { canVisit, landingFor } from "../../src/lib/roles";
import { PERMISSIONS } from "../../src/lib/permissions";

describe("Role-by-Role Access Matrix (Sprint 1 Verification)", () => {
  // Helper to create a request with a role session cookie
  function roleRequest(pathname: string, role: string) {
    return new MockNextRequest(`http://localhost:3001${pathname}`, {
      headers: {
        cookie: `authjs.session-token=role:${role}`,
      },
    });
  }

  // --- 1. ADMIN ROLE ---
  describe("Persona 1: ADMIN", () => {
    test("Permitted: full dashboard access across all administrative pages", async () => {
      const allowedPages = [
        "/",
        "/users",
        "/settings",
        "/content",
        "/payments",
        "/categories",
        "/desks",
        "/ads",
        "/epaper-templates",
        "/review",
        "/reporter",
      ];
      for (const path of allowedPages) {
        const req = roleRequest(path, "ADMIN");
        const res = await proxy(req as any);
        expect(res.status).toBe(200);
        expect(res.headers.get("x-pathname")).toBe(path);
      }
    });

    test("Forbidden: none (ADMIN canVisit all pages)", () => {
      expect(canVisit("ADMIN", "/")).toBe(true);
      expect(canVisit("ADMIN", "/users")).toBe(true);
      expect(canVisit("ADMIN", "/settings")).toBe(true);
    });

    test("API permissions: ADMIN has every permission in PERMISSIONS map", () => {
      for (const [perm, allowedRoles] of Object.entries(PERMISSIONS)) {
        expect(allowedRoles).toContain("ADMIN");
      }
    });
  });

  // --- 2. EDITOR ROLE ---
  describe("Persona 2: EDITOR", () => {
    test("Permitted: editorial surfaces, review, content creation, epaper", async () => {
      const allowedPages = [
        "/",
        "/content",
        "/review",
        "/breaking-news",
        "/epaper",
        "/change-password",
        "/logout",
      ];
      for (const path of allowedPages) {
        const req = roleRequest(path, "EDITOR");
        const res = await proxy(req as any);
        expect(res.status).toBe(200);
      }
    });

    test("Forbidden: administrative / HR / finance pages redirect to landing (/)", async () => {
      const forbiddenAdminPages = [
        "/users",
        "/payments",
        "/settings",
        "/categories",
        "/desks",
        "/ads",
        "/epaper-templates",
      ];
      for (const path of forbiddenAdminPages) {
        const req = roleRequest(path, "EDITOR");
        const res = await proxy(req as any);
        expect(res.status).toBe(307);
        expect(res.headers.get("location")).toBe("http://localhost:3001/");
      }
    });

    test("API permissions: EDITOR can publish and review, but cannot manage users or settings", () => {
      const canPublish = (PERMISSIONS["content.publish"] as readonly string[]).includes("EDITOR");
      const canReview = (PERMISSIONS["content.review"] as readonly string[]).includes("EDITOR");
      const canManageUsers = (PERMISSIONS["user.manage"] as readonly string[]).includes("EDITOR");
      const canWriteSettings = (PERMISSIONS["settings.write"] as readonly string[]).includes("EDITOR");
      const canManagePayments = (PERMISSIONS["payment.manage"] as readonly string[]).includes("EDITOR");

      expect(canPublish).toBe(true);
      expect(canReview).toBe(true);
      expect(canManageUsers).toBe(false);
      expect(canWriteSettings).toBe(false);
      expect(canManagePayments).toBe(false);
    });
  });

  // --- 3. SUB_EDITOR ROLE ---
  describe("Persona 3: SUB_EDITOR", () => {
    test("Permitted: review queue and change-password", async () => {
      const allowedPages = ["/review", "/change-password", "/logout"];
      for (const path of allowedPages) {
        const req = roleRequest(path, "SUB_EDITOR");
        const res = await proxy(req as any);
        expect(res.status).toBe(200);
      }
    });

    test("Root dashboard navigation: SUB_EDITOR is routed to landing (/review)", () => {
      expect(landingFor("SUB_EDITOR")).toBe("/review");
    });

    test("Forbidden: admin and editor-only sections redirect to landing (/review)", async () => {
      const forbiddenPages = [
        "/users",
        "/settings",
        "/page-builder",
        "/epaper",
        "/breaking-news",
        "/polls",
        "/mandi",
        "/comments",
        "/audit-log",
      ];
      for (const path of forbiddenPages) {
        const req = roleRequest(path, "SUB_EDITOR");
        const res = await proxy(req as any);
        expect(res.status).toBe(307);
        expect(res.headers.get("location")).toBe("http://localhost:3001/review");
      }
    });

    test("API permissions: SUB_EDITOR can review articles, but cannot publish or manage settings", () => {
      const canReview = (PERMISSIONS["content.review"] as readonly string[]).includes("SUB_EDITOR");
      const canPublish = (PERMISSIONS["content.publish"] as readonly string[]).includes("SUB_EDITOR");
      const canManageUsers = (PERMISSIONS["user.manage"] as readonly string[]).includes("SUB_EDITOR");

      expect(canReview).toBe(true);
      expect(canPublish).toBe(false);
      expect(canManageUsers).toBe(false);
    });
  });

  // --- 4. REPORTER ROLE ---
  describe("Persona 4: REPORTER", () => {
    test("Permitted: sandboxed reporter portal pages", async () => {
      const allowedPages = [
        "/reporter",
        "/reporter/articles",
        "/reporter/earnings",
        "/reporter/profile",
        "/change-password",
        "/logout",
      ];
      for (const path of allowedPages) {
        const req = roleRequest(path, "REPORTER");
        const res = await proxy(req as any);
        expect(res.status).toBe(200);
      }
    });

    test("Forbidden: all administrative, editorial, and review pages redirect to /reporter", async () => {
      const forbiddenPages = [
        "/",
        "/users",
        "/content",
        "/review",
        "/settings",
        "/payments",
        "/page-builder",
      ];
      for (const path of forbiddenPages) {
        const req = roleRequest(path, "REPORTER");
        const res = await proxy(req as any);
        expect(res.status).toBe(307);
        expect(res.headers.get("location")).toBe("http://localhost:3001/reporter");
      }
    });

    test("API permissions: REPORTER can create articles, but cannot review, publish, or manage staff", () => {
      const canCreate = (PERMISSIONS["content.create"] as readonly string[]).includes("REPORTER");
      const canReview = (PERMISSIONS["content.review"] as readonly string[]).includes("REPORTER");
      const canPublish = (PERMISSIONS["content.publish"] as readonly string[]).includes("REPORTER");
      const canManageUsers = (PERMISSIONS["user.manage"] as readonly string[]).includes("REPORTER");

      expect(canCreate).toBe(true);
      expect(canReview).toBe(false);
      expect(canPublish).toBe(false);
      expect(canManageUsers).toBe(false);
    });
  });

  // --- 5. FORCED PASSWORD CHANGE & REVOKED SESSIONS ---
  describe("Persona 5: Forced Password Change & Revoked Sessions", () => {
    test("Forced password change user is allowed to access /change-password", async () => {
      const req = roleRequest("/change-password", "EDITOR");
      const res = await proxy(req as any);
      expect(res.status).toBe(200);
    });

    test("Unauthenticated visitor requesting protected route redirects to /login", async () => {
      const req = new MockNextRequest("http://localhost:3001/content");
      const res = await proxy(req as any);
      expect(res.status).toBe(307);
      expect(res.headers.get("location")).toContain("/login");
    });

    test("Public routes /login and /logout are always accessible without session", async () => {
      const resLogin = await proxy(new MockNextRequest("http://localhost:3001/login") as any);
      expect(resLogin.status).toBe(200);

      const resLogout = await proxy(new MockNextRequest("http://localhost:3001/logout") as any);
      expect(resLogout.status).toBe(200);
    });
  });
});
