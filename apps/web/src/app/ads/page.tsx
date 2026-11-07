import { redirect } from "next/navigation";

export default function AdsRootRedirect() {
  redirect("/admin/ads");
}

