import { describe, test, expect } from "bun:test";
import { canVisit, landingFor } from "../../src/lib/roles";

describe("Server-Side Defense in Depth: Role & Session Policies", () => {
  describe("Role Landing Pages", () => {
    test("REPORTER lands on /reporter", () => {
      expect(landingFor("REPORTER")).toBe("/reporter");
    });

    test("SUB_EDITOR lands on /review", () => {
      expect(landingFor("SUB_EDITOR")).toBe("/review");
    });

    test("EDITOR lands on /", () => {
      expect(landingFor("EDITOR")).toBe("/");
    });

    test("ADMIN lands on /", () => {
      expect(landingFor("ADMIN")).toBe("/");
    });
  });

  describe("canVisit Access Control", () => {
    test("All roles can visit /change-password and /logout", () => {
      const roles = ["ADMIN", "EDITOR", "SUB_EDITOR", "REPORTER"];
      for (const r of roles) {
        expect(canVisit(r, "/change-password")).toBe(true);
        expect(canVisit(r, "/logout")).toBe(true);
      }
    });

    test("ADMIN can visit all routes", () => {
      expect(canVisit("ADMIN", "/")).toBe(true);
      expect(canVisit("ADMIN", "/users")).toBe(true);
      expect(canVisit("ADMIN", "/settings")).toBe(true);
      expect(canVisit("ADMIN", "/payments")).toBe(true);
      expect(canVisit("ADMIN", "/categories")).toBe(true);
    });

    test("REPORTER cannot visit admin dashboard routes", () => {
      expect(canVisit("REPORTER", "/")).toBe(false);
      expect(canVisit("REPORTER", "/users")).toBe(false);
      expect(canVisit("REPORTER", "/settings")).toBe(false);
      expect(canVisit("REPORTER", "/content")).toBe(false);
      expect(canVisit("REPORTER", "/categories")).toBe(false);
    });

    test("REPORTER can visit reporter portal routes", () => {
      expect(canVisit("REPORTER", "/reporter")).toBe(true);
      expect(canVisit("REPORTER", "/reporter/articles")).toBe(true);
      expect(canVisit("REPORTER", "/reporter/earnings")).toBe(true);
      expect(canVisit("REPORTER", "/reporter/profile")).toBe(true);
    });

    test("SUB_EDITOR is blocked from admin-only and editor-only sections", () => {
      // Admin only
      expect(canVisit("SUB_EDITOR", "/users")).toBe(false);
      expect(canVisit("SUB_EDITOR", "/payments")).toBe(false);
      expect(canVisit("SUB_EDITOR", "/settings")).toBe(false);

      // Editor only
      expect(canVisit("SUB_EDITOR", "/breaking-news")).toBe(false);
      expect(canVisit("SUB_EDITOR", "/epaper")).toBe(false);
      expect(canVisit("SUB_EDITOR", "/page-builder")).toBe(false);

      // Permitted review area
      expect(canVisit("SUB_EDITOR", "/review")).toBe(true);
      expect(canVisit("SUB_EDITOR", "/content")).toBe(true);
    });

    test("EDITOR is allowed editorial pages but blocked from system administration", () => {
      expect(canVisit("EDITOR", "/epaper")).toBe(true);
      expect(canVisit("EDITOR", "/content")).toBe(true);
      expect(canVisit("EDITOR", "/breaking-news")).toBe(true);

      // Blocked from system administration
      expect(canVisit("EDITOR", "/users")).toBe(false);
      expect(canVisit("EDITOR", "/settings")).toBe(false);
      expect(canVisit("EDITOR", "/payments")).toBe(false);
    });
  });

  describe("Password Rotation Redirect Loop Prevention", () => {
    test("Simulate layout logic: does not redirect when already on /change-password", () => {
      const state = { mustChangePassword: true, status: "ok" as const };
      const pathname: string = "/change-password";

      let redirectedTo: string | null = null;
      const redirect = (url: string) => {
        redirectedTo = url;
      };

      const onExitPath =
        pathname === "/login" ||
        pathname === "/logout" ||
        pathname === "/change-password" ||
        pathname.startsWith("/api/");

      if (!onExitPath) {
        if (state.mustChangePassword && pathname && pathname !== "/change-password") {
          redirect("/change-password");
        }
      }

      expect(redirectedTo).toBeNull();
    });

    test("Simulate layout logic: redirects to /change-password when on another dashboard page", () => {
      const state = { mustChangePassword: true, status: "ok" as const };
      const pathname: string = "/content";

      let redirectedTo: string | null = null;
      const redirect = (url: string) => {
        redirectedTo = url;
      };

      const onExitPath =
        pathname === "/login" ||
        pathname === "/logout" ||
        pathname === "/change-password" ||
        pathname.startsWith("/api/");

      if (!onExitPath) {
        if (state.mustChangePassword && pathname && pathname !== "/change-password") {
          redirect("/change-password");
        }
      }

      expect(redirectedTo).toBe("/change-password");
    });

    test("Simulate layout logic: does not loop when pathname is empty", () => {
      const state = { mustChangePassword: true, status: "ok" as const };
      const pathname: string = "";

      let redirectedTo: string | null = null;
      const redirect = (url: string) => {
        redirectedTo = url;
      };

      const onExitPath =
        pathname === "/login" ||
        pathname === "/logout" ||
        pathname === "/change-password" ||
        pathname.startsWith("/api/");

      if (!onExitPath) {
        if (state.mustChangePassword && pathname && pathname !== "/change-password") {
          redirect("/change-password");
        }
      }

      // Must not redirect blindly when pathname is unknown
      expect(redirectedTo).toBeNull();
    });

    test("Simulate layout logic: revoked user redirects to /logout?reason=revoked", () => {
      const state = { status: "gone" as const };
      const pathname: string = "/content";

      let redirectedTo: string | null = null;
      const redirect = (url: string) => {
        redirectedTo = url;
      };

      const onExitPath =
        pathname === "/login" ||
        pathname === "/logout" ||
        pathname === "/change-password" ||
        pathname.startsWith("/api/");

      if (!onExitPath) {
        if (state.status === "gone") {
          redirect("/logout?reason=revoked");
        }
      }

      expect(redirectedTo).toBe("/logout?reason=revoked");
    });
  });
});

