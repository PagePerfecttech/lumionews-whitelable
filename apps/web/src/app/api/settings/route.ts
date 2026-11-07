import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { getPresetHomepageLayout } from "@/lib/preset-layouts";

export async function GET() {
  const session = await requireAuth(["ADMIN"]);
  if (isAuthError(session)) return session;
  try {
    const configs = await prisma.siteConfig.findMany();
    const map: Record<string, string> = {};
    configs.forEach((c) => (map[c.key] = c.value));
    return NextResponse.json(map);
  } catch (error) {
    return apiError(error);
  }
}

export async function PUT(req: NextRequest) {
  const session = await requireAuth(["ADMIN"]);
  if (isAuthError(session)) return session;
  try {
    const body = await req.json();

    // Keep homepage_layout and theme_template synchronized
    const layoutValue = body.homepage_layout || body.theme_template;
    if (layoutValue) {
      body.homepage_layout = String(layoutValue);
      body.theme_template = String(layoutValue);

      // Also update default-homepage template in DB so Page Builder reflects the selected preset
      try {
        const presetLayout = getPresetHomepageLayout(String(layoutValue));
        await prisma.template.updateMany({
          where: { slug: "default-homepage" },
          data: { layout: presetLayout as any },
        });
      } catch (tErr) {
        console.warn("[Settings PUT] Template sync note:", tErr);
      }
    }

    for (const [key, value] of Object.entries(body)) {
      await prisma.siteConfig.upsert({
        where: { key },
        update: { value: String(value) },
        create: { key, value: String(value) },
      });
    }

    try {
      revalidatePath("/", "layout");
      revalidatePath("/");
      revalidatePath("/about");
      revalidatePath("/contact");
      revalidatePath("/mission");
      revalidatePath("/editorial-standards");
      revalidatePath("/ethics-policy");
      revalidatePath("/corrections-policy");
      revalidatePath("/feedback-policy");
      revalidatePath("/diversity-policy");
      revalidatePath("/ownership");
      revalidatePath("/privacy");
      revalidatePath("/terms");
      revalidatePath("/grievance");
    } catch {}

    return NextResponse.json({ success: true });
  } catch (error) {
    return apiError(error);
  }
}
