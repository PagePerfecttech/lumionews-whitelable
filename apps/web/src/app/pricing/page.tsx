import type { Metadata } from "next";
import Link from "next/link";
import { Check, X, ArrowRight } from "lucide-react";
import { SaasPageShell } from "@/components/saas/saas-shell";
import { SAAS_CATALOG_PLANS } from "@/lib/saas-license";

export const metadata: Metadata = {
  title: "Pricing & Packages | NewsLinks.in SaaS",
  description: "Compare Basic Portal, Pro Publisher + ePaper, and Mobile Bundle plans for regional newsrooms.",
  alternates: { canonical: "/pricing" },
};

export default function PricingPage() {
  return (
    <SaasPageShell>
      <div className="not-prose space-y-10">
        <div className="text-center max-w-2xl mx-auto">
          <div className="text-xs font-bold uppercase tracking-widest text-rose-400 mb-2">
            Transparent SaaS Pricing
          </div>
          <h1 className="text-3xl sm:text-4xl font-black text-white">
            Choose the Plan Built for Your Newsroom
          </h1>
          <p className="text-sm text-slate-300 mt-3">
            Every plan includes a 14-day free trial, strict multi-tenant isolation, and Bring Your Own Keys (BYOK) for Cloudflare R2 &amp; OneSignal.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          {SAAS_CATALOG_PLANS.map((plan) => (
            <div
              key={plan.code}
              className={`p-6 rounded-2xl border flex flex-col justify-between ${
                plan.isPopular
                  ? "border-rose-500 bg-gradient-to-b from-slate-900 to-[#160D16] shadow-xl shadow-rose-900/20"
                  : "border-slate-800 bg-slate-950/70"
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-lg font-bold text-white">{plan.name}</h2>
                  {plan.isPopular && (
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/40">
                      Popular
                    </span>
                  )}
                </div>
                <div className="mt-3 text-2xl font-black text-rose-400">{plan.priceFormatted}</div>
                <p className="mt-2 text-xs text-slate-400 leading-relaxed">{plan.description}</p>

                <ul className="mt-5 space-y-2 border-t border-slate-800 pt-4">
                  {plan.features.map((f) => (
                    <li key={f.key} className="flex items-start gap-2 text-xs">
                      {f.included ? (
                        <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      ) : (
                        <X className="w-4 h-4 text-slate-600 shrink-0 mt-0.5" />
                      )}
                      <span className={f.included ? "text-slate-200" : "text-slate-500 line-through"}>
                        {f.name}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <Link
                href="/#register"
                className={`mt-6 w-full py-2.5 rounded-xl text-xs font-bold text-center inline-flex items-center justify-center gap-1.5 ${
                  plan.isPopular
                    ? "bg-gradient-to-r from-[#C41E3A] to-rose-600 text-white"
                    : "border border-slate-700 text-white hover:bg-slate-800"
                }`}
              >
                Start 14-Day Trial <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          ))}
        </div>

        <div className="p-6 rounded-2xl bg-slate-950/80 border border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div>
            <div className="text-base font-bold text-white">Need a custom enterprise migration or live demo?</div>
            <div className="text-xs text-slate-400 mt-1">Talk to our engineering team for multi-edition or custom app deployments.</div>
          </div>
          <Link
            href="/contact"
            className="px-5 py-2.5 rounded-xl bg-white text-slate-900 font-bold text-xs hover:bg-slate-200 transition-colors shrink-0"
          >
            Contact Sales &amp; Request Demo
          </Link>
        </div>
      </div>
    </SaasPageShell>
  );
}
