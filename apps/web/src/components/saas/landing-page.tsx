"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BadgeIndianRupee,
  Bell,
  Check,
  Globe,
  Newspaper,
  Smartphone,
  Sparkles,
  Zap,
} from "lucide-react";
import { Hero3DScene } from "./hero-3d-scene";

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

  const handleSlugChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const clean = e.target.value
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, "")
      .replace(/--+/g, "-");
    setFormData((prev) => ({ ...prev, slug: clean }));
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
    <div className="min-h-screen bg-[#06080F] text-slate-100 font-sans selection:bg-rose-500 selection:text-white relative">
      {/* Subtle architectural grid overlay */}
      <div
        className="pointer-events-none fixed inset-0 opacity-[0.04]"
        style={{
          backgroundImage:
            "linear-gradient(to right, #94a3b8 1px, transparent 1px), linear-gradient(to bottom, #94a3b8 1px, transparent 1px)",
          backgroundSize: "48px 48px",
        }}
      />

      {/* Top Banner Ticker */}
      <div className="relative z-10 bg-gradient-to-r from-rose-700 via-rose-600 to-amber-600 text-white text-xs font-semibold py-2 px-4 text-center tracking-wide flex items-center justify-center gap-2">
        <span className="bg-white/20 px-2 py-0.5 rounded text-[10px] uppercase font-bold tracking-wider">New</span>
        <span>Multi-Tenant News Engine: Launch your news portal at <strong>newslinks.in/yourbrand</strong> or add your custom domain <strong>yourbrand.in</strong> with automated Cloudflare SSL</span>
      </div>

      {/* Navigation Bar */}
      <header className="sticky top-0 z-50 backdrop-blur-xl bg-[#06080F]/80 border-b border-white/[0.06]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-rose-500 to-amber-500 flex items-center justify-center shadow-lg shadow-rose-500/20 font-black text-xl text-white">
              NL
            </div>
            <div>
              <span className="text-xl font-black tracking-tight text-white flex items-center gap-0.5">
                NewsLinks<span className="text-rose-500">.in</span>
              </span>
              <span className="text-[10px] text-slate-400 block tracking-widest uppercase font-medium">Digital News SaaS</span>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-slate-300">
            <a href="#services" className="hover:text-white transition-colors">Platform</a>
            <a href="#pricing" className="hover:text-white transition-colors">Pricing</a>
            <a href="#register" className="hover:text-white transition-colors">Create Portal</a>
            <Link href="/acps" className="hover:text-rose-400 transition-colors">Live Demo</Link>
          </nav>

          <div className="flex items-center gap-3">
            <Link
              href="/admin/login"
              className="px-4 py-2 text-xs font-semibold text-slate-200 hover:text-white bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 rounded-lg transition-all"
            >
              Publisher Login
            </Link>
            <a
              href="#register"
              className="px-4 py-2 text-xs sm:text-sm font-bold text-white bg-gradient-to-r from-rose-600 to-rose-700 hover:from-rose-500 hover:to-rose-600 rounded-lg shadow-lg shadow-rose-600/25 transition-all flex items-center gap-1.5"
            >
              Start Free <ArrowRight className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative pt-16 sm:pt-20 pb-20 overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_60%_at_50%_-10%,rgba(225,29,72,0.16),rgba(255,255,255,0))]" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 text-center">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-rose-500/30 bg-rose-500/10 text-rose-300 text-xs font-semibold mb-7 tracking-wide">
            <Sparkles className="w-3.5 h-3.5 text-rose-400" />
            <span>White-Label Multi-Tenant News Infrastructure</span>
          </div>

          <h1 className="text-4xl sm:text-6xl lg:text-7xl font-black tracking-tight text-white max-w-5xl mx-auto leading-[1.06]">
            Launch Your Digital News Portal in{" "}
            <span className="bg-gradient-to-r from-rose-400 via-rose-500 to-amber-400 bg-clip-text text-transparent">
              60 Seconds
            </span>
          </h1>

          <p className="mt-6 text-base sm:text-lg text-slate-400 max-w-2xl mx-auto font-normal leading-relaxed">
            One platform powering regional journalism. Go live instantly at{" "}
            <strong className="text-slate-200">newslinks.in/yourbrand</strong> or connect your custom domain{" "}
            <strong className="text-slate-200">yournews.in</strong> with automated SSL, e-Paper Studio, and AI Short News.
          </p>

          <div className="mt-9 flex flex-col sm:flex-row items-center justify-center gap-4">
            <a
              href="#register"
              className="w-full sm:w-auto px-7 py-3.5 text-sm sm:text-base font-bold text-white bg-gradient-to-r from-rose-600 to-rose-700 hover:from-rose-500 hover:to-rose-600 rounded-xl shadow-xl shadow-rose-600/25 transition-all hover:-translate-y-0.5 flex items-center justify-center gap-2"
            >
              Start 14-Day Free Trial <ArrowRight className="w-4 h-4" />
            </a>
            <Link
              href="/acps"
              className="w-full sm:w-auto px-7 py-3.5 text-sm sm:text-base font-semibold text-slate-200 hover:text-white bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 rounded-xl transition-all flex items-center justify-center gap-2"
            >
              View Live Demo Portal
            </Link>
          </div>

          {/* Interactive 3D Product & Network Stage */}
          <Hero3DScene />
        </div>
      </section>

      {/* Services Grid */}
      <section id="services" className="relative z-10 py-20 bg-slate-950/60 border-y border-white/[0.06]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-14">
            <h2 className="text-xs font-bold text-rose-400 uppercase tracking-widest">Full-Stack SaaS Infrastructure</h2>
            <p className="mt-2 text-3xl sm:text-4xl font-extrabold text-white tracking-tight">Everything Your Newsroom Needs</p>
            <p className="mt-4 text-slate-400 text-sm sm:text-base">Zero servers to manage, zero deployment hassles. Built to scale from your first reporter to 300+ regional publications.</p>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            {/* Service 1 */}
            <div className="group p-7 rounded-2xl bg-slate-900/60 backdrop-blur border border-white/[0.07] hover:border-rose-500/40 transition-all">
              <div className="h-11 w-11 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-rose-400 mb-5">
                <Newspaper className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-white mb-2.5">Digital e-Paper Studio</h3>
              <p className="text-sm text-slate-400 leading-relaxed mb-4">
                Upload PDF editions and auto-slice high-res interactive pages. Readers can crop article clips and share directly on WhatsApp.
              </p>
              <ul className="text-xs text-slate-400 space-y-2">
                <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-rose-400" /> Automated PDF page rendering</li>
                <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-rose-400" /> Article hotspot clipping &amp; WhatsApp share</li>
                <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-rose-400" /> High-res vector zoom archive</li>
              </ul>
            </div>

            {/* Service 2 */}
            <div className="group p-7 rounded-2xl bg-slate-900/60 backdrop-blur border border-white/[0.07] hover:border-amber-500/40 transition-all">
              <div className="h-11 w-11 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 mb-5">
                <Zap className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-white mb-2.5">AI Short News (7–9 Lines)</h3>
              <p className="text-sm text-slate-400 leading-relaxed mb-4">
                Gemini AI auto-summarizes long articles into punchy 7–9 line Telugu digests with instant card screenshot sharing.
              </p>
              <ul className="text-xs text-slate-400 space-y-2">
                <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-amber-400" /> 80–120 word regional digest</li>
                <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-amber-400" /> Auto card screenshot generation</li>
                <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-amber-400" /> Vertical swipe deck for mobile</li>
              </ul>
            </div>

            {/* Service 3 */}
            <div className="group p-7 rounded-2xl bg-slate-900/60 backdrop-blur border border-white/[0.07] hover:border-cyan-500/40 transition-all">
              <div className="h-11 w-11 rounded-xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400 mb-5">
                <Globe className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-white mb-2.5">Custom Domains &amp; SSL</h3>
              <p className="text-sm text-slate-400 leading-relaxed mb-4">
                Launch at <strong className="text-white">newslinks.in/yourbrand</strong> or connect <strong className="text-white">yournews.in</strong> with automated Cloudflare SSL.
              </p>
              <ul className="text-xs text-slate-400 space-y-2">
                <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-cyan-400" /> Single CNAME to cname.newslinks.in</li>
                <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-cyan-400" /> Automated TLS / SSL provisioning</li>
                <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-cyan-400" /> Built-in Cloudflare DDoS shield</li>
              </ul>
            </div>

            {/* Service 4 */}
            <div className="group p-7 rounded-2xl bg-slate-900/60 backdrop-blur border border-white/[0.07] hover:border-emerald-500/40 transition-all">
              <div className="h-11 w-11 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 mb-5">
                <Bell className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-white mb-2.5">OneSignal Push Alerts</h3>
              <p className="text-sm text-slate-400 leading-relaxed mb-4">
                Drive instant reader traffic with breaking news push notifications directly from your tenant CMS.
              </p>
              <ul className="text-xs text-slate-400 space-y-2">
                <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-emerald-400" /> Web &amp; mobile breaking push</li>
                <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-emerald-400" /> Per-tenant OneSignal App ID vault</li>
                <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-emerald-400" /> Deep-link directly to articles</li>
              </ul>
            </div>

            {/* Service 5 */}
            <div className="group p-7 rounded-2xl bg-slate-900/60 backdrop-blur border border-white/[0.07] hover:border-purple-500/40 transition-all">
              <div className="h-11 w-11 rounded-xl bg-purple-500/10 border border-purple-500/30 flex items-center justify-center text-purple-400 mb-5">
                <Smartphone className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-white mb-2.5">White-Label Flutter Mobile App</h3>
              <p className="text-sm text-slate-400 leading-relaxed mb-4">
                Native iOS &amp; Android apps customized with your logo, colors, district auto-detection, and swipe decks.
              </p>
              <ul className="text-xs text-slate-400 space-y-2">
                <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-purple-400" /> 100% Native Flutter Android &amp; iOS</li>
                <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-purple-400" /> Auto-detect district &amp; constituency</li>
                <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-purple-400" /> WhatsApp headline card sharing</li>
              </ul>
            </div>

            {/* Service 6 */}
            <div className="group p-7 rounded-2xl bg-slate-900/60 backdrop-blur border border-white/[0.07] hover:border-blue-500/40 transition-all">
              <div className="h-11 w-11 rounded-xl bg-blue-500/10 border border-blue-500/30 flex items-center justify-center text-blue-400 mb-5">
                <BadgeIndianRupee className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-white mb-2.5">Turnkey Ad Monetization</h3>
              <p className="text-sm text-slate-400 leading-relaxed mb-4">
                Monetize from day one with Google AdSense or direct sponsor banner placements across articles and e-Paper.
              </p>
              <ul className="text-xs text-slate-400 space-y-2">
                <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-blue-400" /> Instant Google AdSense integration</li>
                <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-blue-400" /> High-visibility sponsor banners</li>
                <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-blue-400" /> e-Paper full-page &amp; margin ads</li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Registration Section */}
      <section id="register" className="py-24 relative overflow-hidden">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="rounded-3xl bg-slate-900 border border-slate-800 shadow-2xl p-8 sm:p-12 relative overflow-hidden">
            <div className="absolute top-0 right-0 w-96 h-96 bg-rose-600/10 rounded-full blur-3xl pointer-events-none" />

            <div className="text-center max-w-xl mx-auto mb-10">
              <span className="text-xs font-bold text-rose-500 uppercase tracking-widest">Instant SaaS Onboarding</span>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-white mt-1">Start Your News Publication</h2>
              <p className="text-slate-400 text-sm mt-2">
                Create your news portal in seconds. Select a URL handle on <strong>newslinks.in</strong> and optionally configure your custom domain.
              </p>
            </div>

            {submitted ? (
              <div className="p-8 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-center">
                <div className="h-16 w-16 mx-auto bg-emerald-500/20 text-emerald-400 rounded-full flex items-center justify-center text-3xl mb-4">
                  ✓
                </div>
                <h3 className="text-2xl font-bold text-white">Publication Registered Successfully!</h3>
                <p className="text-slate-300 text-sm mt-2 max-w-md mx-auto">
                  Your news portal <strong className="text-emerald-400">newslinks.in/{formData.slug}</strong> is live with a 14-day free trial.
                </p>

                {credentials && (
                  <div className="mt-6 max-w-md mx-auto text-left p-5 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5 text-xs">
                    <div className="text-amber-400 font-bold uppercase tracking-wider text-[11px]">
                      Save Your Admin Login Credentials
                    </div>
                    <div className="flex justify-between items-center py-1 border-b border-slate-800/80">
                      <span className="text-slate-400">Admin Email</span>
                      <span className="font-mono text-white font-semibold">{credentials.email}</span>
                    </div>
                    <div className="flex justify-between items-center py-1 border-b border-slate-800/80">
                      <span className="text-slate-400">Temporary Password</span>
                      <span className="font-mono text-emerald-400 font-bold select-all">{credentials.tempPassword}</span>
                    </div>
                    <div className="flex justify-between items-center py-1">
                      <span className="text-slate-400">Staff Login Code</span>
                      <span className="font-mono text-white font-semibold">{credentials.loginCode}</span>
                    </div>
                    <p className="text-[11px] text-slate-400 pt-1">
                      You will be asked to set a new password on your first sign-in.
                    </p>
                  </div>
                )}

                <div className="mt-6 flex flex-wrap justify-center gap-4">
                  <a
                    href={`/${formData.slug}`}
                    className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg text-sm transition-all"
                  >
                    View News Portal
                  </a>
                  <a
                    href={`/${formData.slug}/admin/login`}
                    className="px-6 py-2.5 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded-lg text-sm transition-all"
                  >
                    Sign In to Admin CMS →
                  </a>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-6">
                {errorMsg && (
                  <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs">
                    ⚠️ {errorMsg}
                  </div>
                )}

                <div className="grid sm:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-xs font-bold text-slate-300 uppercase mb-2">Publication Name *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Rayalaseema News, Sunrise Daily"
                      value={formData.publicationName}
                      onChange={(e) => setFormData({ ...formData, publicationName: e.target.value })}
                      className="w-full px-4 py-3 bg-slate-950 border border-slate-700 rounded-xl text-white text-sm focus:border-rose-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-300 uppercase mb-2">
                      Portal URL Handle *
                    </label>
                    <div className="flex rounded-xl bg-slate-950 border border-slate-700 overflow-hidden focus-within:border-rose-500">
                      <span className="px-3 py-3 bg-slate-800 text-slate-400 text-xs font-mono flex items-center border-r border-slate-700">
                        newslinks.in/
                      </span>
                      <input
                        type="text"
                        required
                        placeholder="xyznews"
                        value={formData.slug}
                        onChange={handleSlugChange}
                        className="w-full px-3 py-3 bg-transparent text-white text-sm focus:outline-none font-mono"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-xs font-bold text-slate-300 uppercase mb-2">
                      Custom Domain (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. xyznews.in"
                      value={formData.customDomain}
                      onChange={(e) => setFormData({ ...formData, customDomain: e.target.value })}
                      className="w-full px-4 py-3 bg-slate-950 border border-slate-700 rounded-xl text-white text-sm focus:border-rose-500 focus:outline-none"
                    />
                    <span className="text-[11px] text-slate-400 mt-1 block">Point CNAME to <code className="text-amber-400">cname.newslinks.in</code> for auto-SSL</span>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-300 uppercase mb-2">Language / Edition *</label>
                    <select
                      value={formData.language}
                      onChange={(e) => setFormData({ ...formData, language: e.target.value })}
                      className="w-full px-4 py-3 bg-slate-950 border border-slate-700 rounded-xl text-white text-sm focus:border-rose-500 focus:outline-none"
                    >
                      <option value="Telugu (తెలుగు)">Telugu (తెలుగు - AP & Telangana)</option>
                      <option value="Hindi (हिंदी)">Hindi (हिंदी)</option>
                      <option value="English">English</option>
                      <option value="Tamil (தமிழ்)">Tamil (தமிழ்)</option>
                      <option value="Kannada (ಕನ್ನಡ)">Kannada (ಕನ್ನಡ)</option>
                    </select>
                  </div>
                </div>

                <div className="grid sm:grid-cols-3 gap-6">
                  <div>
                    <label className="block text-xs font-bold text-slate-300 uppercase mb-2">Owner / Editor Name *</label>
                    <input
                      type="text"
                      required
                      placeholder="Full Name"
                      value={formData.ownerName}
                      onChange={(e) => setFormData({ ...formData, ownerName: e.target.value })}
                      className="w-full px-4 py-3 bg-slate-950 border border-slate-700 rounded-xl text-white text-sm focus:border-rose-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-300 uppercase mb-2">Owner Email *</label>
                    <input
                      type="email"
                      required
                      placeholder="editor@xyznews.in"
                      value={formData.ownerEmail}
                      onChange={(e) => setFormData({ ...formData, ownerEmail: e.target.value })}
                      className="w-full px-4 py-3 bg-slate-950 border border-slate-700 rounded-xl text-white text-sm focus:border-rose-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-300 uppercase mb-2">WhatsApp / Phone *</label>
                    <input
                      type="tel"
                      required
                      placeholder="+91 98765 43210"
                      value={formData.ownerPhone}
                      onChange={(e) => setFormData({ ...formData, ownerPhone: e.target.value })}
                      className="w-full px-4 py-3 bg-slate-950 border border-slate-700 rounded-xl text-white text-sm focus:border-rose-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 uppercase mb-2">Select Subscription Plan</label>
                  <div className="grid sm:grid-cols-3 gap-4">
                    <label
                      className={`p-4 rounded-xl border cursor-pointer transition-all ${
                        formData.planId === "basic"
                          ? "bg-rose-500/10 border-rose-500"
                          : "bg-slate-950 border-slate-800 hover:border-slate-700"
                      }`}
                    >
                      <input
                        type="radio"
                        name="planId"
                        value="basic"
                        checked={formData.planId === "basic"}
                        onChange={() => setFormData({ ...formData, planId: "basic" })}
                        className="sr-only"
                      />
                      <div className="text-white font-bold text-sm">Basic Portal</div>
                      <div className="text-rose-400 font-extrabold text-lg mt-1">₹499<span className="text-xs text-slate-400">/mo</span></div>
                      <div className="text-[11px] text-slate-400 mt-2">newslinks.in/xyz, AI summaries & AdSense.</div>
                    </label>

                    <label
                      className={`p-4 rounded-xl border cursor-pointer transition-all relative ${
                        formData.planId === "pro"
                          ? "bg-rose-500/10 border-rose-500"
                          : "bg-slate-950 border-slate-800 hover:border-slate-700"
                      }`}
                    >
                      <span className="absolute -top-2.5 right-3 bg-gradient-to-r from-rose-500 to-amber-500 text-white text-[9px] font-black uppercase px-2 py-0.5 rounded-full">
                        POPULAR
                      </span>
                      <input
                        type="radio"
                        name="planId"
                        value="pro"
                        checked={formData.planId === "pro"}
                        onChange={() => setFormData({ ...formData, planId: "pro" })}
                        className="sr-only"
                      />
                      <div className="text-white font-bold text-sm">Pro Publisher</div>
                      <div className="text-rose-400 font-extrabold text-lg mt-1">₹1,499<span className="text-xs text-slate-400">/mo</span></div>
                      <div className="text-[11px] text-slate-400 mt-2">Custom domain xyznews.in + e-Paper Studio + OneSignal.</div>
                    </label>

                    <label
                      className={`p-4 rounded-xl border cursor-pointer transition-all ${
                        formData.planId === "bundle"
                          ? "bg-rose-500/10 border-rose-500"
                          : "bg-slate-950 border-slate-800 hover:border-slate-700"
                      }`}
                    >
                      <input
                        type="radio"
                        name="planId"
                        value="bundle"
                        checked={formData.planId === "bundle"}
                        onChange={() => setFormData({ ...formData, planId: "bundle" })}
                        className="sr-only"
                      />
                      <div className="text-white font-bold text-sm">Mobile Bundle</div>
                      <div className="text-rose-400 font-extrabold text-lg mt-1">₹2,999<span className="text-xs text-slate-400">/mo</span></div>
                      <div className="text-[11px] text-slate-400 mt-2">Everything in Pro + Native Android & iOS Flutter Apps.</div>
                    </label>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-4 bg-gradient-to-r from-rose-600 to-rose-700 hover:from-rose-500 hover:to-rose-600 disabled:opacity-50 text-white font-bold text-base rounded-xl shadow-xl shadow-rose-600/30 transition-all hover:scale-[1.01]"
                >
                  {submitting ? "Provisioning News Portal..." : "🚀 Create My News Portal (14-Day Free Trial)"}
                </button>
              </form>
            )}
          </div>
        </div>
      </section>

      {/* Pricing Table Section */}
      <section id="pricing" className="py-20 bg-slate-900/40 border-t border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-16">
            <h2 className="text-xs font-bold text-rose-400 uppercase tracking-widest">Transparent SaaS Pricing</h2>
            <p className="mt-2 text-3xl sm:text-4xl font-extrabold text-white">Simple, Affordable Plans for Every Publisher</p>
            <p className="mt-4 text-slate-400">No hidden fees. Includes high-speed hosting, CDN bandwidth, and automated daily database backups.</p>
          </div>

          <div className="grid md:grid-cols-3 gap-8 max-w-6xl mx-auto">
            {/* Tier 1 */}
            <div className="p-8 rounded-3xl bg-slate-900 border border-slate-800 flex flex-col justify-between">
              <div>
                <h3 className="text-xl font-bold text-white">Basic Portal</h3>
                <p className="text-xs text-slate-400 mt-1">Perfect for hyper-local blogs and independent reporters.</p>
                <div className="mt-6 flex items-baseline gap-1">
                  <span className="text-4xl font-black text-white">₹499</span>
                  <span className="text-slate-400 text-sm">/month</span>
                </div>
                <ul className="mt-8 space-y-3 text-sm text-slate-300">
                  <li className="flex items-center gap-2"><span className="text-emerald-400">✓</span> Portal URL: newslinks.in/yournews</li>
                  <li className="flex items-center gap-2"><span className="text-emerald-400">✓</span> 7–9 Lines Short News Format</li>
                  <li className="flex items-center gap-2"><span className="text-emerald-400">✓</span> Google AdSense integration</li>
                  <li className="flex items-center gap-2"><span className="text-emerald-400">✓</span> Unlimited articles & photos</li>
                  <li className="flex items-center gap-2"><span className="text-emerald-400">✓</span> SEO Google News sitemaps</li>
                  <li className="flex items-center gap-2 text-slate-400"><span>✗</span> Custom Domain xyznews.in</li>
                  <li className="flex items-center gap-2 text-slate-400"><span>✗</span> Digital e-Paper Studio</li>
                </ul>
              </div>
              <a
                href="#register"
                onClick={() => setFormData((prev) => ({ ...prev, planId: "basic" }))}
                className="mt-8 block w-full py-3 text-center bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-xl text-sm transition-all"
              >
                Choose Basic
              </a>
            </div>

            {/* Tier 2 */}
            <div className="p-8 rounded-3xl bg-slate-900 border-2 border-rose-500 relative flex flex-col justify-between shadow-2xl shadow-rose-500/10">
              <span className="absolute -top-3.5 left-1/2 -translate-x-1/2 bg-gradient-to-r from-rose-500 to-amber-500 text-white text-[10px] font-black uppercase tracking-widest px-3 py-1 rounded-full shadow-md">
                MOST POPULAR
              </span>
              <div>
                <h3 className="text-xl font-bold text-white">Pro Publisher</h3>
                <p className="text-xs text-slate-400 mt-1">For established publications and daily district newspapers.</p>
                <div className="mt-6 flex items-baseline gap-1">
                  <span className="text-4xl font-black text-rose-500">₹1,499</span>
                  <span className="text-slate-400 text-sm">/month</span>
                </div>
                <ul className="mt-8 space-y-3 text-sm text-slate-300">
                  <li className="flex items-center gap-2"><span className="text-rose-400">✓</span> <strong>Custom Domain (xyznews.in)</strong></li>
                  <li className="flex items-center gap-2"><span className="text-rose-400">✓</span> <strong>Automated Cloudflare SSL</strong></li>
                  <li className="flex items-center gap-2"><span className="text-rose-400">✓</span> <strong>Digital e-Paper Studio & PDF Clipper</strong></li>
                  <li className="flex items-center gap-2"><span className="text-rose-400">✓</span> <strong>OneSignal Push Notifications</strong></li>
                  <li className="flex items-center gap-2"><span className="text-rose-400">✓</span> AI Article Summarizer & Headline Polish</li>
                  <li className="flex items-center gap-2"><span className="text-rose-400">✓</span> Direct Sponsor Ad Banners</li>
                </ul>
              </div>
              <a
                href="#register"
                onClick={() => setFormData((prev) => ({ ...prev, planId: "pro" }))}
                className="mt-8 block w-full py-3.5 text-center bg-gradient-to-r from-rose-600 to-rose-700 hover:from-rose-500 hover:to-rose-600 text-white font-bold rounded-xl text-sm transition-all shadow-lg shadow-rose-600/30"
              >
                Choose Pro Publisher
              </a>
            </div>

            {/* Tier 3 */}
            <div className="p-8 rounded-3xl bg-slate-900 border border-slate-800 flex flex-col justify-between">
              <div>
                <h3 className="text-xl font-bold text-white">Mobile Bundle</h3>
                <p className="text-xs text-slate-400 mt-1">Full omni-channel platform: Web, e-Paper, and Mobile Apps.</p>
                <div className="mt-6 flex items-baseline gap-1">
                  <span className="text-4xl font-black text-white">₹2,999</span>
                  <span className="text-slate-400 text-sm">/month</span>
                </div>
                <ul className="mt-8 space-y-3 text-sm text-slate-300">
                  <li className="flex items-center gap-2"><span className="text-amber-400">✓</span> <strong>Native Flutter Android & iOS Apps</strong></li>
                  <li className="flex items-center gap-2"><span className="text-amber-400">✓</span> Everything in Pro Publisher</li>
                  <li className="flex items-center gap-2"><span className="text-amber-400">✓</span> Auto District Detection (Tirupati, Kadapa...)</li>
                  <li className="flex items-center gap-2"><span className="text-amber-400">✓</span> Card Screenshot Share with Headline</li>
                  <li className="flex items-center gap-2"><span className="text-amber-400">✓</span> YouTube Video-IQ & Channel Automation</li>
                  <li className="flex items-center gap-2"><span className="text-amber-400">✓</span> Dedicated WhatsApp Account Manager</li>
                </ul>
              </div>
              <a
                href="#register"
                onClick={() => setFormData((prev) => ({ ...prev, planId: "bundle" }))}
                className="mt-8 block w-full py-3 text-center bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-xl text-sm transition-all"
              >
                Choose Mobile Bundle
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-800/80 py-12 bg-slate-950">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-rose-500 to-amber-500 flex items-center justify-center font-bold text-white text-base">
              NL
            </div>
            <span className="text-slate-300 text-sm font-semibold">
              NewsLinks.in — Multi-Tenant Regional News SaaS Platform
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-6 text-xs text-slate-400">
            <Link href="/terms" className="hover:text-white transition-colors">
              Terms &amp; Conditions
            </Link>
            <Link href="/privacy" className="hover:text-white transition-colors">
              Privacy Policy
            </Link>
            <Link href="/refund-policy" className="hover:text-rose-400 transition-colors">
              Refund &amp; Cancellation
            </Link>
            <Link href="/shipping-policy" className="hover:text-amber-400 transition-colors">
              Delivery SLA
            </Link>
            <Link href="/superadmin" className="hover:text-amber-400 transition-colors">
              Super Admin Console
            </Link>
            <Link href="/admin/login" className="hover:text-rose-400 transition-colors">
              Publisher Login
            </Link>
            <a href="mailto:support@newslinks.in" className="hover:text-white transition-colors">
              support@newslinks.in
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
