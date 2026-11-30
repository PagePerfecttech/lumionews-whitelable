"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertCircle, RefreshCw } from "lucide-react";
import { useTenantPaths } from "@/lib/use-tenant-paths";

export default function AdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { adminHref } = useTenantPaths();
  useEffect(() => {
    console.error("[admin-error-boundary]", error);
  }, [error]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-muted/40 p-4">
      <Card className="w-full max-w-md shadow-lg border-destructive/20">
        <CardHeader className="text-center space-y-2">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
            <AlertCircle className="h-6 w-6" />
          </div>
          <CardTitle className="text-xl">Admin Session Error</CardTitle>
          <CardDescription>
            An unexpected error occurred while loading this admin view.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {error?.digest && (
            <div className="bg-muted p-2 rounded text-xs font-mono text-muted-foreground text-center">
              Error Digest: {error.digest}
            </div>
          )}
          <p className="text-xs text-muted-foreground text-center">
            {error?.message || "Please refresh or verify your connection and environment variables."}
          </p>
        </CardContent>
        <CardFooter className="flex gap-2">
          <Button variant="outline" className="flex-1" onClick={() => reset()}>
            <RefreshCw className="mr-2 h-4 w-4" />
            Try again
          </Button>
          <Button asChild className="flex-1 bg-red-600 hover:bg-red-700 text-white">
            <Link href={adminHref("/admin/login")}>Back to Login</Link>
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}

