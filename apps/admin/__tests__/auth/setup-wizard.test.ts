import "./mock-next";
import { describe, it, expect, mock } from "bun:test";
import { NextRequest } from "next/server";

// Mock @rayalaseema/db functions before importing the route
let mockHasAdmin = false;
let mockTablesExist = true;
let mockCompleteSetupCalled = false;

mock.module("@rayalaseema/db", () => ({
  getSetupStatus: async () => ({
    databaseConnected: true,
    tablesExist: mockTablesExist,
    hasAdmin: mockHasAdmin,
    setupComplete: mockHasAdmin,
    databaseHost: "neon-test.db.local",
    adminCount: mockHasAdmin ? 1 : 0,
  }),
  applyBaselineSchema: async () => ({
    statementsExecuted: 302,
  }),
  seedInitialMetadata: async () => {},
  completeSetup: async (params: any) => {
    if (mockHasAdmin) {
      throw new Error("SETUP_ALREADY_COMPLETED: An administrator account already exists.");
    }
    mockCompleteSetupCalled = true;
    return {
      success: true,
      adminEmail: params.email,
      adminName: params.name,
      siteTitle: params.siteTitle,
    };
  },
}));

import { GET, POST } from "@/app/api/setup/route";

describe("Setup Wizard API & Security Lock (/api/setup)", () => {
  it("GET returns current setup status when uninitialized", async () => {
    mockHasAdmin = false;
    mockTablesExist = false;

    const res = await GET();
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.status.databaseConnected).toBe(true);
    expect(body.status.hasAdmin).toBe(false);
  });

  it("POST validates input parameters during completion", async () => {
    mockHasAdmin = false;
    mockTablesExist = true;

    // Bad payload: invalid email, short password
    const req = new NextRequest("http://localhost:3001/api/setup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "complete",
        data: {
          name: "A", // too short
          email: "invalid-email",
          password: "123", // too short
          siteTitle: "",
        },
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(400);

    const body = await res.json();
    expect(body.success).toBe(false);
    expect(body.error).toContain("Validation failed");
  });

  it("POST executes completeSetup and provisions first admin", async () => {
    mockHasAdmin = false;
    mockTablesExist = true;
    mockCompleteSetupCalled = false;

    const req = new NextRequest("http://localhost:3001/api/setup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "complete",
        data: {
          name: "Super Admin",
          email: "owner@lumionews.com",
          password: "supersecurepassword123",
          siteTitle: "Rayalaseema News",
          brandColor: "#C41E3A",
        },
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.adminEmail).toBe("owner@lumionews.com");
    expect(mockCompleteSetupCalled).toBe(true);
  });

  it("POST is permanently locked (403 Forbidden) once an admin exists", async () => {
    mockHasAdmin = true; // Admin already created

    const req = new NextRequest("http://localhost:3001/api/setup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "complete",
        data: {
          name: "Intruder",
          email: "attacker@malicious.com",
          password: "attackerpassword123",
          siteTitle: "Hacked",
        },
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(403);

    const body = await res.json();
    expect(body.success).toBe(false);
    expect(body.error).toContain("permanently locked");
  });
});
