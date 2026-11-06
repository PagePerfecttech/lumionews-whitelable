import { NextRequest, NextResponse } from "next/server";

export function GET(req: NextRequest) {
  const url = new URL("/admin/login", req.url);
  // Forward any callbackUrl or error parameters
  req.nextUrl.searchParams.forEach((val, key) => {
    url.searchParams.set(key, val);
  });
  return NextResponse.redirect(url);
}

