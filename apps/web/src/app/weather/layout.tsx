// Metadata carrier for /weather - the page itself is a client component
// ("use client") and cannot export metadata, so without this layout the route
// inherited the ROOT layout's default title verbatim and was the one exact
// homepage-title duplicate on the site (meta audit 2026-08-09).

import type { Metadata } from "next";
import { resolveRequestTenant, tenantCanonicalUrl } from "@/lib/request-tenant";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const reqTenant = await resolveRequestTenant();
  const brand = reqTenant.nameLocal || reqTenant.name || "NewsLinks";
  const canonical = tenantCanonicalUrl(reqTenant, "/weather");

  return {
    title: `Regional Weather Today - ప్రత్యక్ష వాతావరణం | ${brand}`,
    description: `Live district weather updates, forecasts, agricultural advisories, and weather alerts from ${brand}.`,
    alternates: { canonical },
    openGraph: {
      title: `Regional Weather Today - ప్రత్యక్ష వాతావరణం | ${brand}`,
      url: canonical,
      type: "website",
      locale: "te_IN",
    },
  };
}

export default function WeatherLayout({ children }: { children: React.ReactNode }) {
  return children;
}
