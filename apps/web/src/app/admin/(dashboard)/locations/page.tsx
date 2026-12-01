import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { LocationsClient } from "./locations-client";

export const dynamic = "force-dynamic";

export default async function LocationsPage() {
  const session = await auth();
  if (!session?.user) redirect("/admin/login");

  return (
    <div style={{ display: "flex", minHeight: "100vh", background: "#f3f4f6" }}>
      <main className="admin-main">
        <LocationsClient />
      </main>
    </div>
  );
}
