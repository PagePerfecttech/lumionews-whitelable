"use client";

import React, { useState } from "react";
import { CheckCircle2, Send } from "lucide-react";

export function SaasContactForm() {
  const [form, setForm] = useState({
    name: "",
    organization: "",
    email: "",
    phone: "",
    website: "",
    city: "",
    publisherType: "REGIONAL_NEWS",
    requirements: "Pro Publisher + ePaper",
    message: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedId, setSubmittedId] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to submit enquiry.");
      }
      setSubmittedId(data.leadId || "received");
    } catch (err: any) {
      setError(err?.message || "Submission failed. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedId) {
    return (
      <div className="p-6 rounded-xl bg-emerald-950/50 border border-emerald-500/40 text-center space-y-3">
        <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto" />
        <h3 className="text-xl font-bold text-white">Demo &amp; Sales Enquiry Received</h3>
        <p className="text-sm text-slate-300">
          Reference ID: <span className="font-mono text-emerald-300">{submittedId}</span>. Our onboarding team will contact you shortly.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 not-prose">
      {error && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
          {error}
        </div>
      )}

      <div className="grid sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-bold text-slate-300 mb-1.5">Your Name *</label>
          <input
            type="text"
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="Full name"
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-300 mb-1.5">Publication / Organization *</label>
          <input
            type="text"
            required
            value={form.organization}
            onChange={(e) => setForm({ ...form, organization: e.target.value })}
            placeholder="e.g. Deccan Daily"
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-300 mb-1.5">Email Address *</label>
          <input
            type="email"
            required
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            placeholder="editor@publication.in"
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-300 mb-1.5">Phone / WhatsApp *</label>
          <input
            type="text"
            required
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            placeholder="+91 98765 43210"
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-300 mb-1.5">City / State</label>
          <input
            type="text"
            value={form.city}
            onChange={(e) => setForm({ ...form, city: e.target.value })}
            placeholder="Hyderabad / Vijayawada"
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-300 mb-1.5">Package Interest</label>
          <select
            value={form.requirements}
            onChange={(e) => setForm({ ...form, requirements: e.target.value })}
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-sm"
          >
            <option value="Basic Portal (₹499/mo)">Basic Portal (₹499/mo)</option>
            <option value="Pro Publisher + ePaper (₹1,499/mo)">Pro Publisher + ePaper (₹1,499/mo)</option>
            <option value="Mobile Bundle Suite (₹2,999/mo)">Mobile Bundle Suite (₹2,999/mo)</option>
            <option value="Enterprise Custom Setup">Enterprise Custom Setup</option>
          </select>
        </div>
      </div>

      <div>
        <label className="block text-xs font-bold text-slate-300 mb-1.5">Existing Website (if any)</label>
        <input
          type="text"
          value={form.website}
          onChange={(e) => setForm({ ...form, website: e.target.value })}
          placeholder="https://..."
          className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-sm"
        />
      </div>

      <div>
        <label className="block text-xs font-bold text-slate-300 mb-1.5">Requirements &amp; Message *</label>
        <textarea
          rows={4}
          required
          value={form.message}
          onChange={(e) => setForm({ ...form, message: e.target.value })}
          placeholder="Tell us about your daily news volume, ePaper needs, custom domain, or mobile app timeline..."
          className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-sm"
        />
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="w-full py-3 rounded-xl bg-gradient-to-r from-[#C41E3A] to-rose-600 hover:from-[#d92644] hover:to-rose-500 text-white font-bold text-sm inline-flex items-center justify-center gap-2 disabled:opacity-50"
      >
        <Send className="w-4 h-4" />
        {submitting ? "Sending Enquiry..." : "Request Demo & Callback"}
      </button>
    </form>
  );
}
