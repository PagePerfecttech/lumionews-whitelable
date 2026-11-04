import { NextRequest, NextResponse } from "next/server";
import {
  getSetupStatus,
  applyBaselineSchema,
  seedInitialMetadata,
  completeSetup,
} from "@rayalaseema/db";
import { z } from "zod";

export const dynamic = "force-dynamic";

/**
 * GET /api/setup
 * Returns the current database connectivity and setup status.
 */
export async function GET() {
  try {
    const status = await getSetupStatus();
    return NextResponse.json({ success: true, status });
  } catch (error: any) {
    return NextResponse.json(
      {
        success: false,
        error: error?.message || "Failed to determine setup status",
      },
      { status: 500 }
    );
  }
}

const completeSetupSchema = z.object({
  name: z.string().trim().min(2, "Administrator name must be at least 2 characters"),
  email: z.string().trim().email("Please provide a valid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  siteTitle: z.string().trim().min(2, "Publication title must be at least 2 characters"),
  siteTitleLocal: z.string().optional(),
  brandColor: z
    .string()
    .regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, "Invalid hex color code")
    .optional(),
  logoUrl: z.string().optional(),
});

/**
 * POST /api/setup
 * Executes database initialization, seed metadata, and administrator account creation.
 * Permanently locks (403 Forbidden) once an active administrator account exists.
 */
export async function POST(req: NextRequest) {
  try {
    // Security Guard: Check if setup is already complete and locked
    const currentStatus = await getSetupStatus();
    if (currentStatus.hasAdmin) {
      return NextResponse.json(
        {
          success: false,
          error: "Setup is permanently locked. An administrator account already exists.",
        },
        { status: 403 }
      );
    }

    const body = await req.json();
    const action = body?.action;

    if (action === "init-db") {
      const result = await applyBaselineSchema();
      await seedInitialMetadata();
      return NextResponse.json({
        success: true,
        message: "Database schema and metadata initialized successfully.",
        statementsExecuted: result.statementsExecuted,
      });
    }

    if (action === "complete") {
      const parsed = completeSetupSchema.safeParse(body?.data);
      if (!parsed.success) {
        return NextResponse.json(
          {
            success: false,
            error:
              "Validation failed: " +
              parsed.error.issues.map((i) => i.message).join(", "),
            issues: parsed.error.issues,
          },
          { status: 400 }
        );
      }

      const result = await completeSetup(parsed.data);
      return NextResponse.json({
        success: true,
        message: "Setup completed successfully! You can now log in.",
        adminEmail: result.adminEmail,
        adminName: result.adminName,
      });
    }

    return NextResponse.json(
      { success: false, error: "Invalid action specified." },
      { status: 400 }
    );
  } catch (error: any) {
    console.error("[Setup API Error]:", error);
    return NextResponse.json(
      {
        success: false,
        error: error?.message || "Internal server error during setup.",
      },
      { status: 500 }
    );
  }
}

