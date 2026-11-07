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

import { getTenantConfig } from "@rayalaseema/config";

export const revalidate = 600;

const SITE_URL = process.env.SITE_URL || getTenantConfig().siteUrl || "https://lumionews.in";

export const metadata: Metadata = {
  title: "Devotional news - Tirumala, Tirupati, Temples",
  description:
    "TTD news, seva bookings, festival schedules and devotional stories from temple towns - Tirumala, Tirupati, Srisailam, Kanipakam. భక్తి వార్తలు.",
  alternates: { canonical: `${SITE_URL}/devotional` },
  openGraph: {
    title: "Devotional news - భక్తి వార్తలు",
    url: `${SITE_URL}/devotional`,
    type: "website",
    locale: "te_IN",
  },
};

export default async function DevotionalPage() {
  return <CategoryHubView slug="devotional" />;
}
