import Link from "next/link";
import { prisma } from "@rayalaseema/db";

export default async function AdminNotFound() {
  let logoUrl = "/logo.png";
  let siteTitle = "Admin Dashboard";

  try {
    const settings = await prisma.siteConfig.findMany({
      where: { key: { in: ["logo_url", "site_title"] } },
    });
    const map = Object.fromEntries(settings.map((s: { key: string; value: string }) => [s.key, s.value]));
    if (map.logo_url) logoUrl = map.logo_url;
    if (map.site_title) siteTitle = map.site_title;
  } catch {}

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center p-6 text-center">
      <Link href="/" className="mb-6 inline-block">
        <img
          src={logoUrl}
          alt={siteTitle}
          className="h-12 w-auto object-contain mx-auto"
        />
      </Link>
      <div className="bg-white p-8 rounded-2xl shadow-sm border border-gray-200 max-w-md w-full">
        <div className="text-4xl font-extrabold text-red-600 mb-2">404</div>
        <h1 className="text-xl font-bold text-gray-900 mb-2">Page Not Found</h1>
        <p className="text-sm text-gray-600 mb-6">
          The requested admin page or resource does not exist or has moved.
        </p>
        <Link
          href="/"
          className="inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-red-600 text-white font-medium text-sm hover:bg-red-700 transition-colors"
        >
          Return to Dashboard
        </Link>
      </div>
    </div>
  );
}

