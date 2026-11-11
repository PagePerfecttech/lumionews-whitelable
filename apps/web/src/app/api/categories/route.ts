import { NextResponse } from "next/server";
import { getCachedActiveCategories } from "@/lib/cache-utils";

// GET /api/categories - fetch all active categories
export async function GET() {
  const categories = await getCachedActiveCategories();

  return NextResponse.json(categories, {
    headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=60" },
  });
}
