"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bell,
  Check,
  Cloud,
  ExternalLink,
  Globe,
  KeyRound,
  LayoutDashboard,
  Newspaper,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Zap,
} from "lucide-react";

interface RegisterFormData {
  publicationName: string;
  slug: string;
  customDomain: string;
  language: string;
  ownerName: string;
  ownerEmail: string;
  ownerPhone: string;
  planId: string;
}

export function NewsLinksLandingPage() {
  const [formData, setFormData] = useState<RegisterFormData>({
    publicationName: "",
    slug: "",
    customDomain: "",
    language: "Telugu (తెలుగు)",
    ownerName: "",
    ownerEmail: "",
    ownerPhone: "",
    planId: "pro",
  });

  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [credentials, setCredentials] = useState<{
    email: string;
    tempPassword: string;
    loginCode: string;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [slugStatus, setSlugStatus] = useState<{ checking: boolean; available?: boolean; reason?: string }>({
    checking: false,
  });

  const handleSlugChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const clean = e.target.value
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, "")
      .replace(/--+/g, "-");
    setFormData((prev) => ({ ...prev, slug: clean }));
    if (errorMsg) setErrorMsg(null);
    if (!clean || clean.length < 2) {
      setSlugStatus({ checking: false });
      return;
    }
    setSlugStatus({ checking: true });
    fetch(`/api/saas/register?slug=${encodeURIComponent(clean)}`)
      .then((r) => r.json())
      .then((d) => {
        setSlugStatus({ checking: false, available: Boolean(d.available), reason: d.reason });
      })
      .catch(() => setSlugStatus({ checking: false }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);

    try {
      const res = await fetch("/api/saas/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to register publication. Please try again.");
      }

      if (data.credentials) {
        setCredentials(data.credentials);
      }
      setSubmitted(true);
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to register publication.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#070B14] text-slate-100 font-sans selection:bg-[#C41E3A] selection:text-white">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-[#070B14]/85 backdrop-blur-xl border-b border-slate-800/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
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
          </div>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300">
            <a href="#features" className="hover:text-white transition-colors">Modules</a>
            <a href="#byok" className="hover:text-white transition-colors">BYOK Architecture</a>
            <a href="#demos" className="hover:text-white transition-colors">Live Portals</a>
            <Link href="/pricing" className="hover:text-white transition-colors">Pricing</Link>
            <Link href="/contact" className="hover:text-white transition-colors">Contact</Link>
          </nav>

          <div className="flex items-center gap-2.5">
            <Link
              href="/admin/login"
              className="px-3.5 py-2 text-xs font-semibold text-slate-200 hover:text-white border border-slate-700 hover:border-slate-500 rounded-lg transition-colors"
            >
              Publisher Login
            </Link>
            <a
              href="#register"
              className="px-4 py-2 text-xs sm:text-sm font-bold text-white bg-gradient-to-r from-[#C41E3A] to-rose-600 hover:from-[#d92644] hover:to-rose-500 rounded-lg shadow-lg shadow-rose-600/25 transition-all flex items-center gap-1.5"
            >
              Launch Portal <ArrowRight className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-800/80 py-16 sm:py-24">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_rgba(196,30,58,0.22),_transparent_55%),radial-gradient(ellipse_at_bottom_left,_rgba(245,158,11,0.12),_transparent_50%)]" />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-bold mb-6">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                <span>White-Label Regional News SaaS • Strict Tenant Isolation + BYOK</span>
              </div>

              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black tracking-tight text-white leading-[1.08]">
                Launch Your Own{" "}
                <span className="bg-gradient-to-r from-rose-400 via-amber-300 to-rose-500 bg-clip-text text-transparent">
                  Branded News Portal
                </span>{" "}
                &amp; e-Paper in 60 Seconds.
              </h1>

              <p className="mt-6 text-base sm:text-lg text-slate-300 leading-relaxed max-w-2xl">
                Get an isolated newsroom at <strong className="text-white">newslinks.in/yourbrand</strong> or connect your custom domain like{" "}
                <strong className="text-amber-300">acps.smsinfotek.in</strong>. Includes full editorial CMS, digital e-Paper studio, YouTube Video-IQ, and{" "}
                <strong className="text-white">Bring Your Own Keys (R2, OneSignal, Razorpay)</strong>.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <a
                  href="#register"
                  className="px-6 py-3.5 text-sm font-bold text-white bg-gradient-to-r from-[#C41E3A] to-rose-600 hover:from-[#d92644] hover:to-rose-500 rounded-xl shadow-xl shadow-rose-600/30 transition-all inline-flex items-center gap-2"
                >
                  Create Your News Website <ArrowRight className="w-4 h-4" />
                </a>
                <a
                  href="/acps"
                  className="px-6 py-3.5 text-sm font-semibold text-slate-200 bg-slate-900/90 hover:bg-slate-800 border border-slate-700 rounded-xl transition-colors inline-flex items-center gap-2"
                >
                  View Live Demo (ACPS News) <ExternalLink className="w-4 h-4 text-amber-400" />
                </a>
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-6 text-xs font-medium text-slate-400">
                <span className="flex items-center gap-1.5"><Check className="w-4 h-4 text-emerald-400" /> 14-Day Free Trial</span>
                <span className="flex items-center gap-1.5"><Check className="w-4 h-4 text-emerald-400" /> 100% Isolated Tenant Data</span>
                <span className="flex items-center gap-1.5"><Check className="w-4 h-4 text-emerald-400" /> BYOK Cloudflare R2 &amp; OneSignal</span>
              </div>
            </div>

            {/* Live Portals Showcase Card */}
            <div id="demos" className="lg:col-span-5">
              <div className="bg-slate-900/90 backdrop-blur rounded-2xl border border-slate-800 shadow-2xl p-6 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <div>
                    <h2 className="text-sm font-bold text-white">Live Publisher Portals</h2>
                    <p className="text-xs text-slate-400">Inspect real white-label sites powered by NewsLinks</p>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 text-[11px] font-bold border border-emerald-500/30">
                    ● Live Fleet
                  </span>
                </div>

                <a
                  href="/acps"
                  className="block p-4 rounded-xl border border-slate-800 bg-slate-950/70 hover:border-rose-500/60 hover:bg-rose-500/5 transition-all group"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-lg bg-gradient-to-br from-[#C41E3A] to-rose-700 text-white font-black text-sm flex items-center justify-center shadow">
                        AC
                      </div>
                      <div>
                        <div className="text-sm font-bold text-white group-hover:text-rose-400">ACPS News (ఏసీపీఎస్ న్యూస్)</div>
                        <div className="text-xs text-slate-400 font-mono">acps.smsinfotek.in · /acps</div>
                      </div>
                    </div>
                    <ExternalLink className="w-4 h-4 text-slate-500 group-hover:text-rose-400" />
                  </div>
                </a>

                <a
                  href="/arjunnews"
                  className="block p-4 rounded-xl border border-slate-800 bg-slate-950/70 hover:border-amber-500/60 hover:bg-amber-500/5 transition-all group"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-lg bg-gradient-to-br from-blue-600 to-indigo-700 text-white font-black text-sm flex items-center justify-center shadow">
                        AN
                      </div>
                      <div>
                        <div className="text-sm font-bold text-white group-hover:text-amber-300">Arjun News (అర్జున్ న్యూస్)</div>
                        <div className="text-xs text-slate-400 font-mono">newslinks.in/arjunnews</div>
                      </div>
                    </div>
                    <ExternalLink className="w-4 h-4 text-slate-500 group-hover:text-amber-300" />
                  </div>
                </a>

                <div className="pt-3 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
                  <span>Isolated publisher admin console</span>
                  <span className="font-mono text-amber-300 font-semibold">/yourbrand/admin</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Core Modules */}
      <section id="features" className="py-16 sm:py-20 border-b border-slate-800/70 bg-[#0A101D]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-12">
            <h2 className="text-xs font-bold text-rose-400 uppercase tracking-widest">Platform Capabilities</h2>
            <p className="mt-2 text-2xl sm:text-3xl font-black text-white">
              Everything a Regional Digital Newsroom Needs
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            {[
              { icon: LayoutDashboard, title: "Isolated Publisher CMS", desc: "Dedicated admin at newslinks.in/yourbrand/admin with role-based access for Admins, Editors & Reporters." },
              { icon: Newspaper, title: "Digital e-Paper Studio", desc: "Upload daily PDFs, auto-render high-res pages, and let readers clip & share articles directly to WhatsApp." },
              { icon: Zap, title: "AI Short News & Video-IQ", desc: "Auto-sync YouTube channels, generate 7–9 line Telugu short news cards, and schedule breaking tickers." },
              { icon: Globe, title: "Custom Domain & SSL", desc: "Point yourbrand.in via CNAME with automated Cloudflare for SaaS SSL provisioning." },
              { icon: Bell, title: "OneSignal Push Alerts", desc: "Send instant breaking news notifications to web subscribers and mobile app readers." },
              { icon: Smartphone, title: "Flutter Android & iOS Apps", desc: "Upgrade to Mobile Bundle for white-label reader & field-reporter apps powered by your portal API." },
            ].map((feat) => {
              const Icon = feat.icon;
              return (
                <div key={feat.title} className="p-6 rounded-2xl border border-slate-800 bg-slate-900/60 hover:border-slate-700 transition-colors">
                  <div className="w-10 h-10 rounded-xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-400 mb-4">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="text-base font-bold text-white mb-2">{feat.title}</h3>
                  <p className="text-sm text-slate-400 leading-relaxed">{feat.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* BYOK Architecture Highlight */}
      <section id="byok" className="py-14 border-b border-slate-800/70 bg-gradient-to-r from-slate-950 via-[#111827] to-slate-950">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid md:grid-cols-3 gap-6">
          <div className="md:col-span-1">
            <div className="inline-flex items-center gap-2 text-xs font-bold text-amber-400 uppercase tracking-wider mb-2">
              <KeyRound className="w-4 h-4" /> Bring Your Own Keys (BYOK)
            </div>
            <h2 className="text-2xl font-black text-white">You Own Your Cloud, Keys &amp; Revenue.</h2>
            <p className="text-sm text-slate-400 mt-2">
              On first login, our guided BYOK wizard lets you plug in your own storage, push, payment, and AI keys.
            </p>
          </div>
          <div className="md:col-span-2 grid sm:grid-cols-2 gap-4">
            <div className="p-5 rounded-xl bg-slate-900/80 border border-slate-800">
              <Cloud className="w-5 h-5 text-cyan-400 mb-2" />
              <div className="text-sm font-bold text-white">Cloudflare R2 Storage</div>
              <div className="text-xs text-slate-400 mt-1">Store news photos &amp; ePaper PDFs in your own R2 bucket with zero egress fees.</div>
            </div>
            <div className="p-5 rounded-xl bg-slate-900/80 border border-slate-800">
              <ShieldCheck className="w-5 h-5 text-emerald-400 mb-2" />
              <div className="text-sm font-bold text-white">Razorpay, AdSense &amp; OneSignal</div>
              <div className="text-xs text-slate-400 mt-1">100% of ad revenue and reader subscriptions go straight to your own merchant accounts.</div>
            </div>
          </div>
        </div>
      </section>

      {/* Pricing Section */}
      <section id="pricing" className="py-16 sm:py-20 border-b border-slate-800/70">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <h2 className="text-xs font-bold text-rose-400 uppercase tracking-widest">SaaS Packages</h2>
            <p className="mt-2 text-2xl sm:text-3xl font-black text-white">Clear Module Gating by Plan</p>
          </div>

          <div className="grid md:grid-cols-3 gap-6 max-w-5xl mx-auto">
            <div className="p-7 rounded-2xl border border-slate-800 bg-slate-900/70 flex flex-col justify-between">
              <div>
                <h3 className="text-lg font-bold text-white">Basic Portal</h3>
                <div className="mt-3 flex items-baseline gap-1">
                  <span className="text-3xl font-black text-white">₹499</span>
                  <span className="text-slate-400 text-sm">/month</span>
                </div>
                <ul className="mt-6 space-y-2.5 text-sm text-slate-300">
                  <li className="flex items-center gap-2"><Check className="w-4 h-4 text-emerald-400" /> newslinks.in/yourbrand + CMS</li>
                  <li className="flex items-center gap-2"><Check className="w-4 h-4 text-emerald-400" /> Breaking Ticker, Live TV &amp; Polls</li>
                  <li className="flex items-center gap-2"><Check className="w-4 h-4 text-emerald-400" /> Cloudflare R2 &amp; OneSignal BYOK</li>
                </ul>
              </div>
              <a
                href="#register"
                onClick={() => setFormData((prev) => ({ ...prev, planId: "basic" }))}
                className="mt-7 block w-full py-2.5 text-center border border-slate-700 hover:bg-slate-800 text-white font-bold rounded-xl text-sm transition-colors"
              >
                Choose Basic
              </a>
            </div>

            <div className="p-7 rounded-2xl border-2 border-rose-500 bg-gradient-to-b from-slate-900 to-[#160D16] flex flex-col justify-between shadow-xl shadow-rose-900/20">
              <div>
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-bold text-white">Pro Publisher</h3>
                  <span className="text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/40">Popular</span>
                </div>
                <div className="mt-3 flex items-baseline gap-1">
                  <span className="text-3xl font-black text-rose-400">₹1,499</span>
                  <span className="text-slate-400 text-sm">/month</span>
                </div>
                <ul className="mt-6 space-y-2.5 text-sm text-slate-300">
                  <li className="flex items-center gap-2"><Check className="w-4 h-4 text-rose-400" /> Custom Domain (yourbrand.in) + SSL</li>
                  <li className="flex items-center gap-2"><Check className="w-4 h-4 text-rose-400" /> Digital PDF e-Paper Studio</li>
                  <li className="flex items-center gap-2"><Check className="w-4 h-4 text-rose-400" /> YouTube Video-IQ, Mandi &amp; Gold Rates</li>
                </ul>
              </div>
              <a
                href="#register"
                onClick={() => setFormData((prev) => ({ ...prev, planId: "pro" }))}
                className="mt-7 block w-full py-2.5 text-center bg-gradient-to-r from-[#C41E3A] to-rose-600 hover:from-[#d92644] hover:to-rose-500 text-white font-bold rounded-xl text-sm transition-all"
              >
                Choose Pro Publisher
              </a>
            </div>

            <div className="p-7 rounded-2xl border border-slate-800 bg-slate-900/70 flex flex-col justify-between">
              <div>
                <h3 className="text-lg font-bold text-white">Mobile Bundle</h3>
                <div className="mt-3 flex items-baseline gap-1">
                  <span className="text-3xl font-black text-amber-400">₹2,999</span>
                  <span className="text-slate-400 text-sm">/month</span>
                </div>
                <ul className="mt-6 space-y-2.5 text-sm text-slate-300">
                  <li className="flex items-center gap-2"><Check className="w-4 h-4 text-amber-400" /> Everything in Pro Publisher</li>
                  <li className="flex items-center gap-2"><Check className="w-4 h-4 text-amber-400" /> Branded Flutter Android &amp; iOS Apps</li>
                  <li className="flex items-center gap-2"><Check className="w-4 h-4 text-amber-400" /> Mobile Reader API &amp; App Comments</li>
                </ul>
              </div>
              <a
                href="#register"
                onClick={() => setFormData((prev) => ({ ...prev, planId: "bundle" }))}
                className="mt-7 block w-full py-2.5 text-center border border-slate-700 hover:bg-slate-800 text-white font-bold rounded-xl text-sm transition-colors"
              >
                Choose Mobile Bundle
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Registration Form */}
      <section id="register" className="py-16 sm:py-20 bg-[#0A101D]">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 sm:p-10 shadow-2xl">
            <div className="text-center mb-8">
              <h2 className="text-2xl sm:text-3xl font-black text-white">Start Your 14-Day Free Trial</h2>
              <p className="text-sm text-slate-400 mt-2">
                Instant provisioning: get your portal URL, temporary admin password, and BYOK setup wizard immediately.
              </p>
            </div>

            {submitted && credentials ? (
              <div className="p-6 rounded-xl bg-emerald-950/50 border border-emerald-500/40 space-y-4">
                <div className="text-lg font-black text-emerald-300">Your News Portal Is Live!</div>
                <p className="text-xs text-slate-300">
                  Use these credentials to sign in, rotate your temporary password, and complete your BYOK setup wizard:
                </p>
                <div className="grid sm:grid-cols-2 gap-3 text-xs font-mono bg-slate-950 p-4 rounded-xl border border-slate-800">
                  <div><span className="text-slate-400">Admin Email:</span> <strong className="text-white">{credentials.email}</strong></div>
                  <div><span className="text-slate-400">Temp Password:</span> <strong className="text-amber-300">{credentials.tempPassword}</strong></div>
                  <div><span className="text-slate-400">Login Code:</span> <strong className="text-white">{credentials.loginCode}</strong></div>
                  <div><span className="text-slate-400">Portal URL:</span> <strong className="text-emerald-400">/{formData.slug}</strong></div>
                </div>
                <div className="flex flex-wrap gap-3 pt-2">
                  <a
                    href={`/${formData.slug}/admin/login`}
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold inline-flex items-center gap-2"
                  >
                    Open Admin Login <ArrowRight className="w-4 h-4" />
                  </a>
                  <a
                    href={`/${formData.slug}`}
                    className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-sm font-semibold inline-flex items-center gap-2"
                  >
                    View Live Website <ExternalLink className="w-4 h-4" />
                  </a>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
                {errorMsg && (
                  <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
                    {errorMsg}
                  </div>
                )}

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1.5">Publication Name *</label>
                    <input
                      type="text"
                      required
                      value={formData.publicationName}
                      onChange={(e) => setFormData({ ...formData, publicationName: e.target.value })}
                      placeholder="e.g. Vijayawada Times"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-sm focus:border-rose-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1.5">URL Slug *</label>
                    <div className="flex items-center rounded-xl bg-slate-950 border border-slate-700 overflow-hidden focus-within:border-rose-500">
                      <span className="px-3 text-xs text-slate-500 font-mono">newslinks.in/</span>
                      <input
                        type="text"
                        required
                        value={formData.slug}
                        onChange={handleSlugChange}
                        placeholder="vijayawadatimes"
                        className="w-full py-2.5 pr-3 bg-transparent text-white text-sm font-mono focus:outline-none"
                      />
                    </div>
                    {formData.slug.length >= 2 && (
                      <p className={`mt-1 text-[11px] font-medium ${slugStatus.checking ? "text-slate-400" : slugStatus.available ? "text-emerald-400" : "text-rose-400"}`}>
                        {slugStatus.checking
                          ? "Checking availability..."
                          : slugStatus.available
                          ? `✓ newslinks.in/${formData.slug} is available`
                          : slugStatus.reason || "This slug is unavailable."}
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1.5">Owner Name</label>
                    <input
                      type="text"
                      value={formData.ownerName}
                      onChange={(e) => setFormData({ ...formData, ownerName: e.target.value })}
                      placeholder="Your full name"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-sm focus:border-rose-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1.5">Owner Email *</label>
                    <input
                      type="email"
                      required
                      value={formData.ownerEmail}
                      onChange={(e) => setFormData({ ...formData, ownerEmail: e.target.value })}
                      placeholder="editor@yournews.in"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-sm focus:border-rose-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1.5">Phone / WhatsApp</label>
                    <input
                      type="text"
                      value={formData.ownerPhone}
                      onChange={(e) => setFormData({ ...formData, ownerPhone: e.target.value })}
                      placeholder="+91 98765 43210"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-sm focus:border-rose-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1.5">Custom Domain (Optional)</label>
                    <input
                      type="text"
                      value={formData.customDomain}
                      onChange={(e) => setFormData({ ...formData, customDomain: e.target.value })}
                      placeholder="news.yourdomain.in"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-sm focus:border-rose-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-2">Select Package</label>
                  <div className="grid sm:grid-cols-3 gap-3">
                    {[
                      { id: "basic", name: "Basic Portal", price: "₹499", desc: "Portal, Live TV, Polls & BYOK" },
                      { id: "pro", name: "Pro Publisher", price: "₹1,499", desc: "+ ePaper, YouTube & Mandi", popular: true },
                      { id: "bundle", name: "Mobile Bundle", price: "₹2,999", desc: "+ Android & iOS Apps" },
                    ].map((plan) => (
                      <label
                        key={plan.id}
                        className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                          formData.planId === plan.id
                            ? "bg-rose-500/15 border-rose-500"
                            : "bg-slate-950 border-slate-800 hover:border-slate-700"
                        }`}
                      >
                        <input
                          type="radio"
                          name="planId"
                          value={plan.id}
                          checked={formData.planId === plan.id}
                          onChange={() => setFormData({ ...formData, planId: plan.id })}
                          className="sr-only"
                        />
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-sm text-white">{plan.name}</span>
                          {plan.popular && (
                            <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-rose-500 text-white">Popular</span>
                          )}
                        </div>
                        <div className="text-rose-400 font-extrabold text-base mt-1">
                          {plan.price}<span className="text-xs text-slate-400 font-normal">/mo</span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-1">{plan.desc}</div>
                      </label>
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3.5 bg-gradient-to-r from-[#C41E3A] to-rose-600 hover:from-[#d92644] hover:to-rose-500 disabled:opacity-50 text-white font-bold text-sm sm:text-base rounded-xl shadow-lg shadow-rose-600/25 transition-all"
                >
                  {submitting ? "Provisioning Isolated Portal..." : "Create My News Portal (14-Day Free Trial)"}
                </button>
              </form>
            )}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-800 py-10 bg-[#070B14]">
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
