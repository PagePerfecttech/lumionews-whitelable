import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@rayalaseema/db";
import { getServerTenantPrefix } from "@/lib/request-tenant";
import { tenantAdminHref } from "@/lib/tenant-links";
import { EditShell } from "../_components/edit-shell";
import { ChipEditor } from "../_components/chip-editor";

export default async function ExpertiseEditPage() {
  const prefix = await getServerTenantPrefix();
  const ah = (p: string) => tenantAdminHref(p, prefix);
  const session = await auth();
  const userId = (session?.user as any)?.id as string | undefined;
  const role = (session?.user as any)?.role as string | undefined;
  if (!userId) redirect(ah("/admin/login"));
  if (role === "REPORTER") redirect(ah("/admin/reporter/profile"));

  const data = await prisma.user.findUnique({
    where: { id: userId },
    select: { expertise: true },
  });
  if (!data) redirect(ah("/admin/login"));

  return (
    <EditShell
      title="Expertise"
      subtitle="Topics you cover. Surfaced on your author page and in Person JSON-LD."
    >
      <ChipEditor
        initial={(data.expertise ?? []).filter(Boolean)}
        field="expertise"
        inputLabel="Add an expertise area"
        inputPlaceholder="e.g. Politics, Cricket, State budget"
      />
    </EditShell>
  );
}
