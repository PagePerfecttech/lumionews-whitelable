// Spec #4 K3 (#248) - /devotional hub.
//
// Single canonical URL collecting Tirumala-Tirupati Devasthanams (TTD)
// news + Hindu festival schedules + temple-town stories. Articles
// surface by Category.slug = "devotional".
//
// Renders through the shared CategoryHubView so /devotional matches every other
// category hub (image-left lead + 2-col card grid + Trending rail). The richer
// SEO metadata below is kept since this is a hand-curated landing page.

import type { Metadata } from "next";
import { CategoryHubView } from "@/lib/category-render";
import { resolveRequestTenant, tenantCanonicalUrl } from "@/lib/request-tenant";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const reqTenant = await resolveRequestTenant();
  const brand = reqTenant.nameLocal || reqTenant.name || "NewsLinks";
  const canonical = tenantCanonicalUrl(reqTenant, "/devotional");

  return {
    title: `Devotional news - Tirumala, Tirupati, Temples | ${brand}`,
    description: `TTD news, seva bookings, festival schedules and devotional stories from temple towns - Tirumala, Tirupati, Srisailam, Kanipakam. భక్తి వార్తలు - ${brand}.`,
    alternates: { canonical },
    openGraph: {
      title: `Devotional news - భక్తి వార్తలు | ${brand}`,
      url: canonical,
      type: "website",
      locale: "te_IN",
    },
  };
}

export default async function DevotionalPage() {
  return <CategoryHubView slug="devotional" />;
}
