import { redirect } from "next/navigation";

export default function OnboardingKycRedirect() {
  redirect("/admin/onboarding/kyc");
}

