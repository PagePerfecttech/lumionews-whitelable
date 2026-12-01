import { NextRequest, NextResponse } from "next/server";
import { prisma, seedEpaperTemplates } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";

export async function POST(_: NextRequest) {
  const session = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(session)) return session;
  try {
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const res = await seedEpaperTemplates(prisma, tenantId);
    return NextResponse.json({
      success: true,
      count: res.count,
      message: `${res.count} broadsheet templates seeded successfully.`,
    });
  } catch (e) {
    return apiError(e);
  }
}

