"use client";

import React, { useState } from "react";
import Link from "next/link";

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
    <div className="min-h-screen bg-slate-950 text-slate-100 font-sans selection:bg-rose-500 selection:text-white">
      {/* Top Banner Ticker */}
      <div className="bg-gradient-to-r from-rose-700 via-rose-600 to-amber-600 text-white text-xs font-semibold py-2 px-4 text-center tracking-wide flex items-center justify-center gap-2">
        <span className="bg-white/20 px-2 py-0.5 rounded text-[10px] uppercase font-bold tracking-wider">New</span>
        <span>Multi-Tenant News Engine: Launch your news portal at <strong>newslinks.in/yourbrand</strong> or add your custom domain <strong>yourbrand.in</strong> with automated Cloudflare SSL!</span>
      </div>

      {/* Navigation Bar */}
      <header className="sticky top-0 z-50 backdrop-blur-md bg-slate-950/80 border-b border-slate-800/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-xl bg-gradient-to-br from-rose-500 to-amber-500 flex items-center justify-center shadow-lg shadow-rose-500/20 font-black text-2xl text-white">
              NL
            </div>
            <div>
              <span className="text-2xl font-black tracking-tight text-white flex items-center gap-1">
                NewsLinks<span className="text-rose-500">.in</span>
              </span>
              <span className="text-[10px] text-slate-400 block tracking-widest uppercase font-medium">Digital News SaaS Platform</span>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-slate-300">
            <a href="#services" className="hover:text-rose-400 transition-colors">Services</a>
            <a href="#shortnews" className="hover:text-rose-400 transition-colors">Short News</a>
            <a href="#epaper" className="hover:text-rose-400 transition-colors">e-Paper Studio</a>
            <a href="#mobile" className="hover:text-rose-400 transition-colors">Mobile App</a>
            <a href="#pricing" className="hover:text-rose-400 transition-colors">Pricing</a>
            <a href="#register" className="hover:text-rose-400 transition-colors">Register</a>
          </nav>

          <div className="flex items-center gap-3">
            <Link
              href="/superadmin"
              className="px-4 py-2 text-xs font-bold uppercase tracking-wider text-amber-400 hover:text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 rounded-lg transition-all"
            >
              ⚙️ Super Admin
            </Link>
            <a
              href="#register"
              className="px-5 py-2.5 text-sm font-bold text-white bg-gradient-to-r from-rose-600 to-rose-700 hover:from-rose-500 hover:to-rose-600 rounded-lg shadow-lg shadow-rose-600/30 transition-all hover:scale-[1.02]"
            >
              Get Started Free
            </a>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative pt-24 pb-20 overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_80%_at_50%_-20%,rgba(225,29,72,0.18),rgba(255,255,255,0))]" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-rose-500/30 bg-rose-500/10 text-rose-400 text-xs font-bold mb-8 uppercase tracking-widest">
            <span>✨ Complete News Publishing SaaS Platform</span>
          </div>

          <h1 className="text-4xl sm:text-6xl lg:text-7xl font-black tracking-tight text-white max-w-5xl mx-auto leading-[1.1]">
            Launch Your Digital News Portal in <span className="bg-gradient-to-r from-rose-400 via-rose-500 to-amber-400 bg-clip-text text-transparent">60 Seconds</span>
          </h1>

          <p className="mt-6 text-lg sm:text-xl text-slate-400 max-w-3xl mx-auto font-normal leading-relaxed">
            One platform powering regional journalism. Host instantly at <strong className="text-slate-200">newslinks.in/yournews</strong> or bring your custom domain <strong className="text-slate-200">yournews.in</strong> with automated Cloudflare SSL, 7–9 line short news summaries, digital e-paper, and OneSignal push notifications.
          </p>

          <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4">
            <a
              href="#register"
              className="w-full sm:w-auto px-8 py-4 text-base font-bold text-white bg-gradient-to-r from-rose-600 to-rose-700 hover:from-rose-500 hover:to-rose-600 rounded-xl shadow-xl shadow-rose-600/30 transition-all hover:-translate-y-0.5 text-center"
            >
              🚀 Start 14-Day Free Trial
            </a>
            <a
              href="/superadmin"
              className="w-full sm:w-auto px-8 py-4 text-base font-semibold text-slate-300 hover:text-white bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-xl transition-all text-center flex items-center justify-center gap-2"
            >
              <span>🔑 Super Admin Portal</span>
            </a>
          </div>

          {/* Feature Badges */}
          <div className="mt-16 grid grid-cols-2 md:grid-cols-4 gap-4 max-w-4xl mx-auto text-left">
            <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800/80 backdrop-blur">
              <div className="text-rose-400 text-lg font-bold">⚡ Short News</div>
              <div className="text-xs text-slate-400 mt-1">7–9 lines quick Telugu digest + screenshot card share.</div>
            </div>
            <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800/80 backdrop-blur">
              <div className="text-amber-400 text-lg font-bold">📰 e-Paper Studio</div>
              <div className="text-xs text-slate-400 mt-1">PDF clipping, interactive crop hotspots & edition archive.</div>
            </div>
            <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800/80 backdrop-blur">
              <div className="text-emerald-400 text-lg font-bold">🌐 Custom Domains</div>
              <div className="text-xs text-slate-400 mt-1">Use your own domain with 60s automated Cloudflare SSL.</div>
            </div>
            <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800/80 backdrop-blur">
              <div className="text-cyan-400 text-lg font-bold">🔔 OneSignal Push</div>
              <div className="text-xs text-slate-400 mt-1">Instant breaking alerts to web readers & Flutter mobile app.</div>
            </div>
          </div>
        </div>
      </section>

      {/* Services Grid */}
      <section id="services" className="py-20 bg-slate-900/40 border-y border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-16">
            <h2 className="text-xs font-bold text-rose-400 uppercase tracking-widest">Full-Stack SaaS Services</h2>
            <p className="mt-2 text-3xl sm:text-4xl font-extrabold text-white">Everything Your News Agency Needs</p>
            <p className="mt-4 text-slate-400">Zero servers to manage, zero deployment hassles. One unified platform operated effortlessly from the Super Admin cockpit.</p>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            {/* Service 1 */}
            <div className="p-8 rounded-2xl bg-slate-900/80 border border-slate-800 hover:border-rose-500/40 transition-all">
              <div className="h-12 w-12 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-2xl text-rose-400 mb-6">
                📰
              </div>
              <h3 className="text-xl font-bold text-white mb-3">Digital e-Paper Studio</h3>
              <p className="text-sm text-slate-400 leading-relaxed mb-4">
                Upload publication PDF pages and our auto-slicer creates high-res interactive editions. Readers can crop, share article clips on WhatsApp, and view district-wise editions.
              </p>
              <ul className="text-xs text-slate-400 space-y-2">
                <li className="flex items-center gap-2"><span className="text-rose-400">✓</span> Automated PDF page rendering</li>
                <li className="flex items-center gap-2"><span className="text-rose-400">✓</span> Article hotspot clipping & WhatsApp share</li>
                <li className="flex items-center gap-2"><span className="text-rose-400">✓</span> High-res SVG/WebP vector zoom</li>
              </ul>
            </div>

            {/* Service 2 */}
            <div className="p-8 rounded-2xl bg-slate-900/80 border border-slate-800 hover:border-amber-500/40 transition-all">
              <div className="h-12 w-12 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-2xl text-amber-400 mb-6">
                ⚡
              </div>
              <h3 className="text-xl font-bold text-white mb-3">Short News Format (7–9 Lines)</h3>
              <p className="text-sm text-slate-400 leading-relaxed mb-4">
                Deliver quick, punchy news cards tailored for fast readers. Built-in Gemini AI auto-summarizes long articles into 7–9 Telugu lines with 1-click card screenshot sharing.
              </p>
              <ul className="text-xs text-slate-400 space-y-2">
                <li className="flex items-center gap-2"><span className="text-amber-400">✓</span> 7–9 lines (80–120 words) Telugu digest</li>
                <li className="flex items-center gap-2"><span className="text-amber-400">✓</span> Native card screenshot generation on share</li>
                <li className="flex items-center gap-2"><span className="text-amber-400">✓</span> Vertical swipe deck like Inshorts</li>
              </ul>
            </div>

            {/* Service 3 */}
            <div className="p-8 rounded-2xl bg-slate-900/80 border border-slate-800 hover:border-cyan-500/40 transition-all">
              <div className="h-12 w-12 rounded-xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-2xl text-cyan-400 mb-6">
                🌐
              </div>
              <h3 className="text-xl font-bold text-white mb-3">Custom Domains & Cloudflare SSL</h3>
              <p className="text-sm text-slate-400 leading-relaxed mb-4">
                Launch with your primary path <strong className="text-white">newslinks.in/xyznews</strong> or map your own custom domain <strong className="text-white">xyznews.in</strong> with automated SSL via Cloudflare for SaaS.
              </p>
              <ul className="text-xs text-slate-400 space-y-2">
                <li className="flex items-center gap-2"><span className="text-cyan-400">✓</span> Single CNAME to cname.newslinks.in</li>
                <li className="flex items-center gap-2"><span className="text-cyan-400">✓</span> Free automated Let's Encrypt / Google SSL</li>
                <li className="flex items-center gap-2"><span className="text-cyan-400">✓</span> Built-in Cloudflare DDoS shield</li>
              </ul>
            </div>

            {/* Service 4 */}
            <div className="p-8 rounded-2xl bg-slate-900/80 border border-slate-800 hover:border-emerald-500/40 transition-all">
              <div className="h-12 w-12 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-2xl text-emerald-400 mb-6">
                🔔
              </div>
              <h3 className="text-xl font-bold text-white mb-3">OneSignal Push Notifications</h3>
              <p className="text-sm text-slate-400 leading-relaxed mb-4">
                Drive recurring reader traffic with automated breaking news push notifications. Integrated directly into the Super Admin and Tenant CMS with 1-click test triggers.
              </p>
              <ul className="text-xs text-slate-400 space-y-2">
                <li className="flex items-center gap-2"><span className="text-emerald-400">✓</span> Instant breaking news web & mobile push</li>
                <li className="flex items-center gap-2"><span className="text-emerald-400">✓</span> Tenant-level OneSignal App ID setup</li>
                <li className="flex items-center gap-2"><span className="text-emerald-400">✓</span> Deep link direct to published article</li>
              </ul>
            </div>

            {/* Service 5 */}
            <div className="p-8 rounded-2xl bg-slate-900/80 border border-slate-800 hover:border-purple-500/40 transition-all">
              <div className="h-12 w-12 rounded-xl bg-purple-500/10 border border-purple-500/30 flex items-center justify-center text-2xl text-purple-400 mb-6">
                📱
              </div>
              <h3 className="text-xl font-bold text-white mb-3">White-Label Flutter Mobile App</h3>
              <p className="text-sm text-slate-400 leading-relaxed mb-4">
                Get high-performance native iOS and Android apps customized with your publication's logo, colors, location auto-detection, and short-news vertical swipe decks.
              </p>
              <ul className="text-xs text-slate-400 space-y-2">
                <li className="flex items-center gap-2"><span className="text-purple-400">✓</span> 100% Native Flutter for Android & iOS</li>
                <li className="flex items-center gap-2"><span className="text-purple-400">✓</span> Auto-detect user's district in Rayalaseema & AP</li>
                <li className="flex items-center gap-2"><span className="text-purple-400">✓</span> Card screenshot sharing to WhatsApp</li>
              </ul>
            </div>

            {/* Service 6 */}
            <div className="p-8 rounded-2xl bg-slate-900/80 border border-slate-800 hover:border-blue-500/40 transition-all">
              <div className="h-12 w-12 rounded-xl bg-blue-500/10 border border-blue-500/30 flex items-center justify-center text-2xl text-blue-400 mb-6">
                💰
              </div>
              <h3 className="text-xl font-bold text-white mb-3">Turnkey Ad Monetization</h3>
              <p className="text-sm text-slate-400 leading-relaxed mb-4">
                Monetize your audience immediately. Enter your Google AdSense Publisher ID or sell direct sponsor banner ads across article pages, e-paper margins, and category decks.
              </p>
              <ul className="text-xs text-slate-400 space-y-2">
                <li className="flex items-center gap-2"><span className="text-blue-400">✓</span> Instant Google AdSense ID integration</li>
                <li className="flex items-center gap-2"><span className="text-blue-400">✓</span> High-visibility sponsor banners</li>
                <li className="flex items-center gap-2"><span className="text-blue-400">✓</span> e-Paper full-page and quarter-page ads</li>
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
