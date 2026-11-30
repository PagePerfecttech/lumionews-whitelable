"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Rss } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useTenantPaths } from "@/lib/use-tenant-paths";

export default function DeprecatedNewsFeedPage() {
  const router = useRouter();
  const { adminHref } = useTenantPaths();

  useEffect(() => {
    router.replace(adminHref("/admin/rss-import"));
  }, [router, adminHref]);

  return (
    <div className="flex flex-col items-center justify-center min-h-[50vh] p-6 text-center space-y-4">
      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-orange-500/10 text-orange-600">
        <Rss className="h-6 w-6" />
      </div>
      <h2 className="text-xl font-bold">Redirecting to RSS & Media Wire Import...</h2>
      <p className="text-sm text-muted-foreground max-w-md">
        The legacy news feed has been replaced by the RSS & Media Import system with automatic media downloads and story extraction.
      </p>
      <div className="flex items-center gap-2 pt-2">
        <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
        <Button asChild size="sm">
          <Link href={adminHref("/admin/rss-import")}>Go to RSS Import</Link>
        </Button>
      </div>
    </div>
  );
}
