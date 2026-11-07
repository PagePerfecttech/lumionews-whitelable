"use client";

import { useEffect } from "react";
import { SessionProvider } from "next-auth/react";
import type { Session } from "next-auth";
import { TooltipProvider } from "@/components/ui/tooltip";

export function AdminProviders({
  children,
  session,
}: {
  children: React.ReactNode;
  session: Session | null;
}) {
  useEffect(() => {
    // Admin dashboard uses a high-contrast clean light theme. Remove reader dark class.
    document.documentElement.classList.remove("dark");
    document.documentElement.classList.add("light");
  }, []);

  return (
    <SessionProvider session={session}>
      <TooltipProvider delayDuration={200}>
        <div className="admin-root light text-gray-900" style={{ colorScheme: "light" }}>
          {children}
        </div>
      </TooltipProvider>
    </SessionProvider>
  );
}

