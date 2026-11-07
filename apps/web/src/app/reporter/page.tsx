import { redirect } from "next/navigation";

export default function ReporterRootRedirect() {
  redirect("/admin/reporter");
}

