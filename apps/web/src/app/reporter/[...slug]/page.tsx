import { redirect } from "next/navigation";

export default async function ReporterSubrouteRedirect({
  params,
}: {
  params: Promise<{ slug: string[] }>;
}) {
  const { slug } = await params;
  const path = Array.isArray(slug) ? slug.join("/") : "";
  redirect(`/admin/reporter${path ? `/${path}` : ""}`);
}

