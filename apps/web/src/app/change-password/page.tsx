import { redirect } from "next/navigation";

export default function ChangePasswordRedirect() {
  redirect("/admin/change-password");
}

