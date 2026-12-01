import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { getSiteConfig } from "@/lib/db-queries";
import { resolveRequestTenant, getTenantContentWhere, tenantCanonicalUrl } from "@/lib/request-tenant";
import { tenantPublicHref } from "@/lib/tenant-links";
import { prisma } from "@rayalaseema/db";
import { PollsClient, type PollDTO } from "./polls-client";
import { isFeatureAllowed } from "@/lib/saas-license";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const reqTenant = await resolveRequestTenant();
  const config = await getSiteConfig(reqTenant.slug || undefined);
  const brand = config.site_title || reqTenant.name || "News Portal";
  const canonical = tenantCanonicalUrl(reqTenant, "/polls");
  return {
    title: `ప్రజాభిప్రాయ పోల్స్ | Reader Polls - ${brand}`,
    description: `Participate in live reader polls and public opinion surveys on ${brand}.`,
    alternates: { canonical },
  };
}

export default async function PollsPage() {
  const reqTenant = await resolveRequestTenant();
  const tenantWhere = getTenantContentWhere(reqTenant);
  const isPollsAllowed = await isFeatureAllowed("enablePolls", reqTenant.slug || undefined);
  const [config, polls] = await Promise.all([
    getSiteConfig(reqTenant.slug || undefined),
    isPollsAllowed
      ? prisma.poll.findMany({
          where: {
            active: true,
            ...tenantWhere,
            OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
          },
          include: { options: { orderBy: { id: "asc" } } },
          orderBy: { createdAt: "desc" },
          take: 25,
        })
      : Promise.resolve([]),
  ]);

  const initialPolls: PollDTO[] = polls.map((p) => {
    const totalVotes = p.options.reduce((sum, o) => sum + o.votes, 0);
    return {
      id: p.id,
      question: p.question,
      allowMultiple: p.allowMultiple,
      expiresAt: p.expiresAt ? p.expiresAt.toISOString() : null,
      totalVotes,
      voted: false,
      options: p.options.map((o) => ({
        id: o.id,
        text: o.text,
        votes: o.votes,
        percentage: totalVotes > 0 ? Math.round((o.votes / totalVotes) * 100) : 0,
        youVoted: false,
      })),
    };
  });

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col justify-between">
      <div>
        <SiteHeader config={config} />
        <main className="max-w-3xl mx-auto px-4 py-8">
          <div className="mb-6">
            <h1 className="text-2xl md:text-3xl font-black text-gray-900">ప్రజాభిప్రాయ పోల్స్ · Reader Polls</h1>
            <p className="text-sm text-gray-600 mt-1">
              ప్రస్తుత అంశాలపై మీ అభిప్రాయాన్ని తెలియజేయండి.
            </p>
          </div>
          <PollsClient initialPolls={initialPolls} />
        </main>
      </div>
      <SiteFooter config={config} />
    </div>
  );
}
