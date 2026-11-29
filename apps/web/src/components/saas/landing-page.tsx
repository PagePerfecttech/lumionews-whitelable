"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BadgeIndianRupee,
  Bell,
  Check,
  ExternalLink,
  Globe,
  LayoutDashboard,
  Newspaper,
  ShieldCheck,
  Smartphone,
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
    <div className="min-h-screen bg-white text-slate-900 font-sans selection:bg-[#C41E3A] selection:text-white">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-lg bg-[#C41E3A] flex items-center justify-center font-black text-white text-sm tracking-tight">
              NL
            </div>
            <div>
              <span className="text-lg font-black tracking-tight text-slate-900">
                NewsLinks<span className="text-[#C41E3A]">.in</span>
              </span>
              <span className="hidden sm:block text-[10px] text-slate-500 uppercase tracking-wider font-semibold leading-none">
                LumioNews White-Label SaaS
              </span>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#features" className="hover:text-slate-900 transition-colors">Features</a>
            <a href="#demos" className="hover:text-slate-900 transition-colors">Live Portals</a>
            <a href="#pricing" className="hover:text-slate-900 transition-colors">Pricing</a>
            <a href="#register" className="hover:text-slate-900 transition-colors">Create Portal</a>
          </nav>

          <div className="flex items-center gap-2.5">
            <Link
              href="/admin/login"
              className="px-3.5 py-2 text-xs font-semibold text-slate-700 hover:text-slate-900 border border-slate-200 hover:border-slate-300 rounded-lg transition-colors"
            >
              Publisher Login
            </Link>
            <a
              href="#register"
              className="px-4 py-2 text-xs sm:text-sm font-bold text-white bg-[#C41E3A] hover:bg-[#a6172f] rounded-lg transition-colors flex items-center gap-1.5"
            >
              Start Free Trial <ArrowRight className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="bg-slate-50 border-b border-slate-200 py-16 sm:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-50 border border-rose-200 text-[#C41E3A] text-xs font-bold mb-6">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>White-Label News CMS • Built for Regional Publishers</span>
              </div>

              <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-slate-900 leading-[1.12]">
                Run Your Own Branded News Website, e-Paper &amp; Mobile App.
              </h1>

              <p className="mt-5 text-base sm:text-lg text-slate-600 leading-relaxed max-w-2xl">
                Launch your publication at <strong className="text-slate-900">newslinks.in/yourbrand</strong> or connect your own domain like{" "}
                <strong className="text-slate-900">acps.smsinfotek.in</strong>. Includes full editorial CMS, digital e-Paper clipper, Telugu short-news cards, and AdSense monetization.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <a
                  href="#register"
                  className="px-6 py-3.5 text-sm font-bold text-white bg-[#C41E3A] hover:bg-[#a6172f] rounded-lg shadow-sm transition-colors inline-flex items-center gap-2"
                >
                  Create Your News Website <ArrowRight className="w-4 h-4" />
                </a>
                <a
                  href="/acps"
                  className="px-6 py-3.5 text-sm font-semibold text-slate-800 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors inline-flex items-center gap-2"
                >
                  View Live Demo (ACPS News) <ExternalLink className="w-4 h-4 text-slate-500" />
                </a>
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-6 text-xs font-medium text-slate-500">
                <span className="flex items-center gap-1.5"><Check className="w-4 h-4 text-emerald-600" /> 14-Day Free Trial</span>
                <span className="flex items-center gap-1.5"><Check className="w-4 h-4 text-emerald-600" /> Isolated Admin CMS (/yourbrand/admin)</span>
                <span className="flex items-center gap-1.5"><Check className="w-4 h-4 text-emerald-600" /> Custom Domain Ready</span>
              </div>
            </div>

            {/* Clean Live Portals Card */}
            <div id="demos" className="lg:col-span-5">
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">Live Publisher Portals</h2>
                    <p className="text-xs text-slate-500">Click any tenant below to inspect the live news website</p>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[11px] font-bold border border-emerald-200">
                    Online
                  </span>
                </div>

                <a
                  href="/acps"
                  className="block p-4 rounded-xl border border-slate-200 hover:border-[#C41E3A] hover:bg-rose-50/30 transition-all group"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-lg bg-[#C41E3A] text-white font-black text-sm flex items-center justify-center">
                        AC
                      </div>
                      <div>
                        <div className="text-sm font-bold text-slate-900 group-hover:text-[#C41E3A]">ACPS News (ఏసీపీఎస్ న్యూస్)</div>
                        <div className="text-xs text-slate-500 font-mono">newslinks.in/acps</div>
                      </div>
                    </div>
                    <ExternalLink className="w-4 h-4 text-slate-400 group-hover:text-[#C41E3A]" />
                  </div>
                </a>

                <a
                  href="/arjunnews"
                  className="block p-4 rounded-xl border border-slate-200 hover:border-blue-600 hover:bg-blue-50/30 transition-all group"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-lg bg-blue-600 text-white font-black text-sm flex items-center justify-center">
                        AN
                      </div>
                      <div>
                        <div className="text-sm font-bold text-slate-900 group-hover:text-blue-600">Arjun News (అర్జున్ న్యూస్)</div>
                        <div className="text-xs text-slate-500 font-mono">newslinks.in/arjunnews</div>
                      </div>
                    </div>
                    <ExternalLink className="w-4 h-4 text-slate-400 group-hover:text-blue-600" />
                  </div>
                </a>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                  <span>Each portal gets its own isolated admin</span>
                  <span className="font-mono text-slate-700 font-semibold">/slug/admin</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Core Features */}
      <section id="features" className="py-16 sm:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-12">
            <h2 className="text-xs font-bold text-[#C41E3A] uppercase tracking-wider">Platform Capabilities</h2>
            <p className="mt-2 text-2xl sm:text-3xl font-extrabold text-slate-900">
              Built Specifically for Regional &amp; Telugu Newsrooms
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            <div className="p-6 rounded-xl border border-slate-200 bg-white">
              <LayoutDashboard className="w-6 h-6 text-[#C41E3A] mb-4" />
              <h3 className="text-base font-bold text-slate-900 mb-2">Isolated Publisher Admin CMS</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Manage breaking news, articles, categories, reporters, and homepage layouts from <span className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">newslinks.in/yourbrand/admin</span>.
              </p>
            </div>

            <div className="p-6 rounded-xl border border-slate-200 bg-white">
              <Newspaper className="w-6 h-6 text-[#C41E3A] mb-4" />
              <h3 className="text-base font-bold text-slate-900 mb-2">Digital e-Paper Studio</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Upload PDF editions, render crisp pages, and let readers clip individual articles to share directly on WhatsApp.
              </p>
            </div>

            <div className="p-6 rounded-xl border border-slate-200 bg-white">
              <Zap className="w-6 h-6 text-[#C41E3A] mb-4" />
              <h3 className="text-base font-bold text-slate-900 mb-2">AI Short News (7–9 Lines)</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Summarize long stories into concise 7–9 line Telugu news cards with automatic screenshot sharing.
              </p>
            </div>

            <div className="p-6 rounded-xl border border-slate-200 bg-white">
              <Globe className="w-6 h-6 text-[#C41E3A] mb-4" />
              <h3 className="text-base font-bold text-slate-900 mb-2">Custom Domain &amp; SSL</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Start on a NewsLinks URL and connect your own <span className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">.in</span> or <span className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">.com</span> domain anytime.
              </p>
            </div>

            <div className="p-6 rounded-xl border border-slate-200 bg-white">
              <Bell className="w-6 h-6 text-[#C41E3A] mb-4" />
              <h3 className="text-base font-bold text-slate-900 mb-2">OneSignal Push Notifications</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Send instant breaking-news alerts to web and mobile subscribers using your own OneSignal App ID.
              </p>
            </div>

            <div className="p-6 rounded-xl border border-slate-200 bg-white">
              <div className="flex items-center gap-2 mb-4">
                <Smartphone className="w-6 h-6 text-[#C41E3A]" />
                <BadgeIndianRupee className="w-6 h-6 text-slate-400" />
              </div>
              <h3 className="text-base font-bold text-slate-900 mb-2">Mobile App &amp; Ad Monetization</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Optional native Flutter Android/iOS app plus built-in Google AdSense and direct sponsor banner slots.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Registration Section */}
      <section id="register" className="py-16 sm:py-20 bg-slate-50 border-y border-slate-200">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-10">
            <div className="text-center max-w-xl mx-auto mb-8">
              <span className="text-xs font-bold text-[#C41E3A] uppercase tracking-wider">Instant Onboarding</span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1">Create Your News Website</h2>
              <p className="text-slate-600 text-sm mt-2">
                Choose your portal URL on <strong>newslinks.in</strong> and get immediate access to your news site and Admin CMS.
              </p>
            </div>

            {submitted ? (
              <div className="p-6 sm:p-8 rounded-xl bg-emerald-50 border border-emerald-200 text-center">
                <div className="h-12 w-12 mx-auto bg-emerald-600 text-white rounded-full flex items-center justify-center mb-4">
                  <Check className="w-6 h-6" />
                </div>
                <h3 className="text-xl font-bold text-slate-900">Your News Portal is Live!</h3>
                <p className="text-slate-600 text-sm mt-2 max-w-md mx-auto">
                  Your website <strong className="text-emerald-700">newslinks.in/{formData.slug}</strong> has been created with starter categories and sample articles.
                </p>

                {credentials && (
                  <div className="mt-6 max-w-md mx-auto text-left p-5 rounded-xl bg-white border border-slate-200 space-y-2.5 text-xs">
                    <div className="text-slate-900 font-bold uppercase tracking-wider text-[11px]">
                      Save Your Admin Login Credentials
                    </div>
                    <div className="flex justify-between items-center py-1.5 border-b border-slate-100">
                      <span className="text-slate-500">Admin Email</span>
                      <span className="font-mono text-slate-900 font-semibold">{credentials.email}</span>
                    </div>
                    <div className="flex justify-between items-center py-1.5 border-b border-slate-100">
                      <span className="text-slate-500">Temporary Password</span>
                      <span className="font-mono text-emerald-700 font-bold select-all">{credentials.tempPassword}</span>
                    </div>
                    <div className="flex justify-between items-center py-1.5">
                      <span className="text-slate-500">Staff Login Code</span>
                      <span className="font-mono text-slate-900 font-semibold">{credentials.loginCode}</span>
                    </div>
                    <p className="text-[11px] text-slate-500 pt-1">
                      You will be prompted to set a new password on your first sign-in.
                    </p>
                  </div>
                )}

                <div className="mt-6 flex flex-wrap justify-center gap-3">
                  <a
                    href={`/${formData.slug}`}
                    className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-sm transition-colors"
                  >
                    Open News Website
                  </a>
                  <a
                    href={`/${formData.slug}/admin/login`}
                    className="px-5 py-2.5 bg-[#C41E3A] hover:bg-[#a6172f] text-white font-bold rounded-lg text-sm transition-colors"
                  >
                    Sign In to Admin CMS →
                  </a>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
                {errorMsg && (
                  <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
                    {errorMsg}
                  </div>
                )}

                <div className="grid sm:grid-cols-2 gap-5">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase mb-1.5">Publication Name *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Rayalaseema News, Sunrise Daily"
                      value={formData.publicationName}
                      onChange={(e) => setFormData({ ...formData, publicationName: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-slate-900 text-sm focus:border-[#C41E3A] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase mb-1.5">Portal URL Handle *</label>
                    <div className="flex rounded-lg bg-white border border-slate-300 overflow-hidden focus-within:border-[#C41E3A]">
                      <span className="px-3 py-2.5 bg-slate-100 text-slate-600 text-xs font-mono flex items-center border-r border-slate-300">
                        newslinks.in/
                      </span>
                      <input
                        type="text"
                        required
                        placeholder="xyznews"
                        value={formData.slug}
                        onChange={handleSlugChange}
                        className="w-full px-3 py-2.5 bg-transparent text-slate-900 text-sm font-mono focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-5">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase mb-1.5">Custom Domain (Optional)</label>
                    <input
                      type="text"
                      placeholder="e.g. xyznews.in"
                      value={formData.customDomain}
                      onChange={(e) => setFormData({ ...formData, customDomain: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-slate-900 text-sm focus:border-[#C41E3A] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase mb-1.5">Primary Language</label>
                    <select
                      value={formData.language}
                      onChange={(e) => setFormData({ ...formData, language: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-slate-900 text-sm focus:border-[#C41E3A] focus:outline-none"
                    >
                      <option value="Telugu (తెలుగు)">Telugu (తెలుగు)</option>
                      <option value="English">English</option>
                      <option value="Hindi (हिन्दी)">Hindi (हिन्दी)</option>
                      <option value="Tamil (தமிழ்)">Tamil (தமிழ்)</option>
                      <option value="Kannada (ಕನ್ನಡ)">Kannada (ಕನ್ನಡ)</option>
                    </select>
                  </div>
                </div>

                <div className="grid sm:grid-cols-3 gap-4 pt-4 border-t border-slate-200">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase mb-1.5">Your Name *</label>
                    <input
                      type="text"
                      required
                      placeholder="Editor / Owner"
                      value={formData.ownerName}
                      onChange={(e) => setFormData({ ...formData, ownerName: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-slate-900 text-sm focus:border-[#C41E3A] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase mb-1.5">Email *</label>
                    <input
                      type="email"
                      required
                      placeholder="editor@xyznews.in"
                      value={formData.ownerEmail}
                      onChange={(e) => setFormData({ ...formData, ownerEmail: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-slate-900 text-sm focus:border-[#C41E3A] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase mb-1.5">WhatsApp / Phone *</label>
                    <input
                      type="tel"
                      required
                      placeholder="+91 98480 12345"
                      value={formData.ownerPhone}
                      onChange={(e) => setFormData({ ...formData, ownerPhone: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-slate-900 text-sm focus:border-[#C41E3A] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-2">Select Plan</label>
                  <div className="grid sm:grid-cols-3 gap-3">
                    {[
                      { id: "basic", name: "Basic Portal", price: "₹499", desc: "newslinks.in/slug + Short News + AdSense" },
                      { id: "pro", name: "Pro Publisher", price: "₹1,499", desc: "Custom Domain + e-Paper + OneSignal", popular: true },
                      { id: "bundle", name: "Mobile Bundle", price: "₹2,999", desc: "Everything in Pro + Android & iOS Apps" },
                    ].map((plan) => (
                      <label
                        key={plan.id}
                        className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                          formData.planId === plan.id
                            ? "bg-rose-50 border-[#C41E3A]"
                            : "bg-white border-slate-200 hover:border-slate-300"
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
                          <span className="font-bold text-sm text-slate-900">{plan.name}</span>
                          {plan.popular && (
                            <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#C41E3A] text-white">Popular</span>
                          )}
                        </div>
                        <div className="text-[#C41E3A] font-extrabold text-base mt-1">{plan.price}<span className="text-xs text-slate-500 font-normal">/mo</span></div>
                        <div className="text-[11px] text-slate-600 mt-1">{plan.desc}</div>
                      </label>
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3.5 bg-[#C41E3A] hover:bg-[#a6172f] disabled:opacity-50 text-white font-bold text-sm sm:text-base rounded-lg shadow-sm transition-colors"
                >
                  {submitting ? "Creating Your News Portal..." : "Create My News Portal (14-Day Free Trial)"}
                </button>
              </form>
            )}
          </div>
        </div>
      </section>

      {/* Pricing Section */}
      <section id="pricing" className="py-16 sm:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <h2 className="text-xs font-bold text-[#C41E3A] uppercase tracking-wider">Pricing</h2>
            <p className="mt-2 text-2xl sm:text-3xl font-extrabold text-slate-900">Simple Plans for Every Publisher</p>
          </div>

          <div className="grid md:grid-cols-3 gap-6 max-w-5xl mx-auto">
            <div className="p-7 rounded-xl border border-slate-200 bg-white flex flex-col justify-between">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Basic Portal</h3>
                <div className="mt-3 flex items-baseline gap-1">
                  <span className="text-3xl font-black text-slate-900">₹499</span>
                  <span className="text-slate-500 text-sm">/month</span>
                </div>
                <ul className="mt-6 space-y-2.5 text-sm text-slate-600">
                  <li className="flex items-center gap-2"><Check className="w-4 h-4 text-emerald-600" /> newslinks.in/yourbrand</li>
                  <li className="flex items-center gap-2"><Check className="w-4 h-4 text-emerald-600" /> Unlimited articles &amp; photos</li>
                  <li className="flex items-center gap-2"><Check className="w-4 h-4 text-emerald-600" /> Google News sitemaps &amp; AdSense</li>
                </ul>
              </div>
              <a
                href="#register"
                onClick={() => setFormData((prev) => ({ ...prev, planId: "basic" }))}
                className="mt-7 block w-full py-2.5 text-center border border-slate-300 hover:bg-slate-50 text-slate-900 font-bold rounded-lg text-sm transition-colors"
              >
                Choose Basic
              </a>
            </div>

            <div className="p-7 rounded-xl border-2 border-[#C41E3A] bg-white flex flex-col justify-between shadow-sm">
              <div>
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-bold text-slate-900">Pro Publisher</h3>
                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-rose-50 text-[#C41E3A] border border-rose-200">Recommended</span>
                </div>
                <div className="mt-3 flex items-baseline gap-1">
                  <span className="text-3xl font-black text-[#C41E3A]">₹1,499</span>
                  <span className="text-slate-500 text-sm">/month</span>
                </div>
                <ul className="mt-6 space-y-2.5 text-sm text-slate-600">
                  <li className="flex items-center gap-2"><Check className="w-4 h-4 text-[#C41E3A]" /> Custom Domain (yourbrand.in) + SSL</li>
                  <li className="flex items-center gap-2"><Check className="w-4 h-4 text-[#C41E3A]" /> Digital e-Paper Studio &amp; PDF Clipper</li>
                  <li className="flex items-center gap-2"><Check className="w-4 h-4 text-[#C41E3A]" /> OneSignal Push &amp; AI Short News</li>
                </ul>
              </div>
              <a
                href="#register"
                onClick={() => setFormData((prev) => ({ ...prev, planId: "pro" }))}
                className="mt-7 block w-full py-2.5 text-center bg-[#C41E3A] hover:bg-[#a6172f] text-white font-bold rounded-lg text-sm transition-colors"
              >
                Choose Pro Publisher
              </a>
            </div>

            <div className="p-7 rounded-xl border border-slate-200 bg-white flex flex-col justify-between">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Mobile Bundle</h3>
                <div className="mt-3 flex items-baseline gap-1">
                  <span className="text-3xl font-black text-slate-900">₹2,999</span>
                  <span className="text-slate-500 text-sm">/month</span>
                </div>
                <ul className="mt-6 space-y-2.5 text-sm text-slate-600">
                  <li className="flex items-center gap-2"><Check className="w-4 h-4 text-emerald-600" /> Everything in Pro Publisher</li>
                  <li className="flex items-center gap-2"><Check className="w-4 h-4 text-emerald-600" /> Branded Flutter Android &amp; iOS Apps</li>
                  <li className="flex items-center gap-2"><Check className="w-4 h-4 text-emerald-600" /> YouTube Video-IQ &amp; Priority Support</li>
                </ul>
              </div>
              <a
                href="#register"
                onClick={() => setFormData((prev) => ({ ...prev, planId: "bundle" }))}
                className="mt-7 block w-full py-2.5 text-center border border-slate-300 hover:bg-slate-50 text-slate-900 font-bold rounded-lg text-sm transition-colors"
              >
                Choose Mobile Bundle
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200 py-10 bg-slate-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="h-7 w-7 rounded-md bg-[#C41E3A] flex items-center justify-center font-bold text-white text-xs">
              NL
            </div>
            <span className="text-slate-700 text-sm font-semibold">
              NewsLinks.in — Powered by LumioNews
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-5 text-xs text-slate-500">
            <Link href="/terms" className="hover:text-slate-900 transition-colors">Terms</Link>
            <Link href="/privacy" className="hover:text-slate-900 transition-colors">Privacy</Link>
            <Link href="/refund-policy" className="hover:text-slate-900 transition-colors">Refund Policy</Link>
            <Link href="/admin/login" className="hover:text-slate-900 transition-colors">Publisher Login</Link>
            <Link href="/superadmin" className="hover:text-slate-900 transition-colors">Super Admin</Link>
            <a href="mailto:support@newslinks.in" className="hover:text-slate-900 transition-colors">support@newslinks.in</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
