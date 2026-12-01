import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@rayalaseema/db";
import { getServerTenantPrefix } from "@/lib/request-tenant";
import { tenantAdminHref } from "@/lib/tenant-links";
import { EditShell } from "../_components/edit-shell";
import { PhoneForm } from "./phone-form";

export default async function PhoneEditPage() {
  const prefix = await getServerTenantPrefix();
  const ah = (p: string) => tenantAdminHref(p, prefix);
  const session = await auth();
  const userId = (session?.user as any)?.id as string | undefined;
  const role = (session?.user as any)?.role as string | undefined;
  if (!userId) redirect(ah("/admin/login"));
  if (role === "REPORTER") redirect(ah("/admin/reporter/profile"));

  const data = await prisma.user.findUnique({
    where: { id: userId },
    select: { phone: true },
  });
  if (!data) redirect(ah("/admin/login"));

  return (
    <EditShell
      title="Phone"
      subtitle="Only the editorial team can see this. Used for desk-side coordination."
    >
      <PhoneForm initialPhone={data.phone ?? ""} />
    </EditShell>
  );
}
