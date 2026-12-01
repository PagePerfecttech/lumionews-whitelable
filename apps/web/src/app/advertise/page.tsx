import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { getSiteConfig } from "@/lib/db-queries";
import { resolveRequestTenant, tenantCanonicalUrl } from "@/lib/request-tenant";
import { tenantPublicHref } from "@/lib/tenant-links";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const reqTenant = await resolveRequestTenant();
  const config = await getSiteConfig(reqTenant.slug || undefined);
  const brand = config.site_title || reqTenant.name || "News Portal";
  const canonical = tenantCanonicalUrl(reqTenant, "/advertise");
  return {
    title: `ప్రకటనలు | Advertise With Us - ${brand}`,
    description: `Advertise your brand on ${brand}. Display banners, sponsored content, and ePaper ad slots.`,
    alternates: { canonical },
  };
}

export default async function AdvertisePage() {
  const reqTenant = await resolveRequestTenant();
  const ph = (p: string) => tenantPublicHref(p, reqTenant.pathPrefix);
  const config = await getSiteConfig(reqTenant.slug || undefined);
  const brand = config.site_title || reqTenant.name || "News Portal";
  const brandLocal = config.site_title_local || brand;
  const email = config.ads_contact_email || config.contact_email || "";
  const phone = config.ads_contact_phone || config.contact_phone || "";

  const placements = [
    { name: "Header Leaderboard (728×90 / 970×90)", desc: "High-visibility masthead placement across desktop & mobile." },
    { name: "Sidebar Square & Tall (300×250)", desc: "Sticky and in-rail slots alongside breaking and trending stories." },
    { name: "In-Article & Mid-Feed Banners", desc: "Native display placements inside article bodies and category bands." },
    { name: "ePaper Front & Inside Editions", desc: "Direct brand placement inside daily digital ePaper editions." },
  ];

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col justify-between">
      <div>
        <SiteHeader config={config} />
        <main className="max-w-4xl mx-auto px-4 py-10">
          <h1 className="text-3xl font-black text-gray-900 mb-2">ప్రకటనలు · Advertise With {brandLocal}</h1>
          <p className="text-gray-600 mb-8">
            Reach engaged regional and Telugu digital readers across web, mobile, and digital ePaper editions on {brand}.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
            {placements.map((p) => (
              <div key={p.name} className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm">
                <h2 className="text-base font-bold text-gray-900">{p.name}</h2>
                <p className="text-sm text-gray-600 mt-1">{p.desc}</p>
              </div>
            ))}
          </div>

          <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
            <h2 className="text-lg font-bold text-gray-900 mb-2">సంప్రదించండి · Advertising Desk</h2>
            <p className="text-sm text-gray-600 mb-4">
              For rate cards, custom sponsorships, and regional campaign packages, reach out to our advertising team:
            </p>
            <div className="space-y-1.5 text-sm text-gray-800">
              {email ? (
                <p>
                  <strong>Email:</strong>{" "}
                  <a href={`mailto:${email}`} className="text-red-600 font-semibold hover:underline">
                    {email}
                  </a>
                </p>
              ) : null}
              {phone ? (
                <p>
                  <strong>Phone:</strong>{" "}
                  <a href={`tel:${phone}`} className="text-red-600 font-semibold hover:underline">
                    {phone}
                  </a>
                </p>
              ) : null}
              {!email && !phone ? (
                <p className="text-gray-500">
                  Please visit our <Link href={ph("/contact")} className="text-red-600 font-semibold hover:underline">Contact page</Link> to get in touch with the publisher.
                </p>
              ) : null}
            </div>
          </div>
        </main>
      </div>
      <SiteFooter config={config} />
    </div>
  );
}
