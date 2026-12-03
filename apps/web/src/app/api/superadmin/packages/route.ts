
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { isSuperAdminAuthenticated } from "@/lib/superadmin-guard";

export const dynamic = "force-dynamic";

export interface SaasPackageItem {
  id: string;
  name: string;
  price: string;
  amountInr: number;
  desc: string;
  modules: [string, boolean][];
}

const DEFAULT_PACKAGES: SaasPackageItem[] = [
  {
    id: "basic",
    name: "Basic Portal",
    price: "₹499/mo",
    amountInr: 499,
    desc: "White-label news portal with breaking ticker, Live TV, reader polls, and BYOK storage & push.",
    modules: [
      ["Web Portal & CMS", true],
      ["Breaking News Ticker", true],
      ["24x7 Live TV Player", true],
      ["Interactive Polls", true],
      ["Cloudflare R2 & OneSignal BYOK", true],
      ["Digital PDF ePaper Studio", false],
      ["YouTube Auto-Sync & Video IQ", false],
      ["Mandi & Gold/Silver Rates", false],
      ["Stringers & Field Reporters", false],
      ["Consumer Mobile App API", false],
    ],
  },
  {
    id: "pro",
    name: "Pro Publisher + ePaper",
    price: "₹1,499/mo",
    amountInr: 1499,
    desc: "Complete regional newsroom with ePaper clipper, YouTube Video IQ, Mandi, Gold/Silver & Custom Domain SSL.",
    modules: [
      ["Web Portal & CMS", true],
      ["Breaking News Ticker", true],
      ["24x7 Live TV Player", true],
      ["Interactive Polls", true],
      ["Cloudflare R2 & OneSignal BYOK", true],
      ["Digital PDF ePaper Studio", true],
      ["YouTube Auto-Sync & Video IQ", true],
      ["Mandi & Gold/Silver Rates", true],
      ["Stringers & Field Reporters", true],
      ["Consumer Mobile App API", false],
    ],
  },
  {
    id: "bundle",
    name: "Mobile Bundle Suite",
    price: "₹2,999/mo",
    amountInr: 2999,
    desc: "Enterprise suite with Flutter Android & iOS mobile apps, app comments, and priority support.",
    modules: [
      ["Web Portal & CMS", true],
      ["Breaking News Ticker", true],
      ["24x7 Live TV Player", true],
      ["Interactive Polls", true],
      ["Cloudflare R2 & OneSignal BYOK", true],
      ["Digital PDF ePaper Studio", true],
      ["YouTube Auto-Sync & Video IQ", true],
      ["Mandi & Gold/Silver Rates", true],
      ["Stringers & Field Reporters", true],
      ["Consumer Mobile App API", true],
    ],
  },
];

const CONFIG_KEY = "saas_packages_catalog";

async function loadPackages(): Promise<SaasPackageItem[]> {
  const row = await prisma.siteConfig.findFirst({
    where: { tenantId: null, key: CONFIG_KEY },
  });
  if (!row?.value) return DEFAULT_PACKAGES;
  try {
    const parsed = JSON.parse(row.value);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_PACKAGES;
  } catch {
    return DEFAULT_PACKAGES;
  }
}

async function savePackages(items: SaasPackageItem[]) {
  const existing = await prisma.siteConfig.findFirst({
    where: { tenantId: null, key: CONFIG_KEY },
    select: { id: true },
  });
  const value = JSON.stringify(items);
  if (existing) {
    await prisma.siteConfig.update({ where: { id: existing.id }, data: { value } });
  } else {
    await prisma.siteConfig.create({ data: { tenantId: null, key: CONFIG_KEY, value } });
  }
}

export async function GET(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  if (!(await isSuperAdminAuthenticated(req))) {
    return screenPatchstackResponse((NextResponse.json({ error: "Unauthorized" }, { status: 401 })), req, psProtection);
  }
  const packages = await loadPackages();
  return screenPatchstackResponse((NextResponse.json({ packages })), req, psProtection);
}

export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  if (!(await isSuperAdminAuthenticated(req))) {
    return screenPatchstackResponse((NextResponse.json({ error: "Unauthorized" }, { status: 401 })), req, psProtection);
  }
  const body = await req.json().catch(() => ({}));
  const id = String(body.id || "").trim().toLowerCase().replace(/[^a-z0-9_-]/g, "");
  const name = String(body.name || "").trim();
  const amountInr = Math.max(0, Number(body.amountInr) || 0);
  const price = String(body.price || `₹${amountInr}/mo`).trim();
  const desc = String(body.desc || "").trim();
  if (!id || !name) {
    return screenPatchstackResponse((NextResponse.json({ error: "Package ID and Name are required" }, { status: 400 })), req, psProtection);
  }

  const packages = await loadPackages();
  const idx = packages.findIndex((p) => p.id === id);
  const item: SaasPackageItem = {
    id,
    name,
    price,
    amountInr,
    desc,
    modules: Array.isArray(body.modules)
      ? body.modules
      : idx >= 0
        ? packages[idx].modules
        : DEFAULT_PACKAGES[0].modules,
  };
  if (idx >= 0) packages[idx] = item;
  else packages.push(item);

  await savePackages(packages);
  return screenPatchstackResponse((NextResponse.json({ success: true, packages })), req, psProtection);
}

export async function DELETE(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  if (!(await isSuperAdminAuthenticated(req))) {
    return screenPatchstackResponse((NextResponse.json({ error: "Unauthorized" }, { status: 401 })), req, psProtection);
  }
  const id = req.nextUrl.searchParams.get("id") || "";
  if (["basic", "pro", "bundle"].includes(id)) {
    return screenPatchstackResponse((NextResponse.json({ error: "Core plans cannot be deleted" }, { status: 400 })), req, psProtection);
  }
  const packages = (await loadPackages()).filter((p) => p.id !== id);
  await savePackages(packages);
  return screenPatchstackResponse((NextResponse.json({ success: true, packages })), req, psProtection);
}
