import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

export function SaasPageShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[#070B14] text-slate-100 font-sans flex flex-col">
      <header className="sticky top-0 z-40 bg-[#070B14]/90 backdrop-blur-xl border-b border-slate-800/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-[#C41E3A] to-amber-500 flex items-center justify-center font-black text-white text-sm tracking-tight shadow-lg shadow-rose-600/30">
              NL
            </div>
            <div>
              <span className="text-lg font-black tracking-tight text-white">
                NewsLinks<span className="text-rose-500">.in</span>
              </span>
              <span className="hidden sm:block text-[10px] text-slate-400 uppercase tracking-widest font-semibold leading-none">
                Multi-Tenant Newsroom SaaS
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-2.5">
            <Link href="/pricing" className="hidden sm:inline-block px-3 py-2 text-xs font-semibold text-slate-300 hover:text-white transition-colors">
              Pricing
            </Link>
            <Link href="/contact" className="hidden sm:inline-block px-3 py-2 text-xs font-semibold text-slate-300 hover:text-white transition-colors">
              Contact
            </Link>
            <Link
              href="/admin/login"
              className="px-3.5 py-2 text-xs font-semibold text-slate-200 hover:text-white border border-slate-700 hover:border-slate-500 rounded-lg transition-colors"
            >
              Publisher Login
            </Link>
            <Link
              href="/#register"
              className="px-4 py-2 text-xs sm:text-sm font-bold text-white bg-gradient-to-r from-[#C41E3A] to-rose-600 hover:from-[#d92644] hover:to-rose-500 rounded-lg shadow-lg shadow-rose-600/25 transition-all flex items-center gap-1.5"
            >
              Launch Portal <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="bg-slate-900/75 border border-slate-800 rounded-2xl p-6 sm:p-10 shadow-2xl prose prose-invert prose-slate max-w-none [&_h1]:!text-white [&_h1]:text-2xl [&_h1]:sm:text-3xl [&_h1]:font-black [&_h1]:mb-4 [&_h2]:!text-white [&_h2]:text-lg [&_h2]:font-bold [&_h2]:mt-8 [&_h2]:mb-3 [&_p]:!text-slate-300 [&_p]:leading-relaxed [&_li]:!text-slate-300 [&_a]:!text-rose-400 [&_strong]:!text-white">
          {children}
        </div>
      </main>

      <footer className="border-t border-slate-800 py-8 bg-[#070B14]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="h-7 w-7 rounded-md bg-[#C41E3A] flex items-center justify-center font-bold text-white text-xs">
              NL
            </div>
            <span className="text-slate-300 text-sm font-semibold">
              NewsLinks.in — Multi-Tenant Newsroom SaaS
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-5 text-xs text-slate-400">
            <Link href="/terms" className="hover:text-white transition-colors">Terms</Link>
            <Link href="/privacy" className="hover:text-white transition-colors">Privacy</Link>
            <Link href="/refund-policy" className="hover:text-white transition-colors">Refund Policy</Link>
            <Link href="/admin/login" className="hover:text-white transition-colors">Publisher Login</Link>
            <Link href="/superadmin" className="hover:text-white transition-colors">Super Admin</Link>
            <a href="mailto:support@newslinks.in" className="hover:text-white transition-colors">support@newslinks.in</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
