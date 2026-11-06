"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { getTenantConfig } from "@rayalaseema/config";
import { categoryHref, normalizeSectionHref } from "@/lib/category-href";

interface FooterProps {
  config?: Record<string, string>;
  // Server-fetched FOOTER menu items. When provided (via SiteFooter / a server
  // page), the columns render in the initial HTML - no empty-then-grow reflow,
  // so scroll position is preserved on refresh. Omitted on client-only pages,
  // which fall back to the mount fetch.
  footerItems?: any[];
  // Mega-footer columns (all districts + all categories) - server-provided by
  // SiteFooter; rendered after the Menu Builder columns as crawl insurance.
  megaColumns?: FooterColumn[];
}

// A footer nav column = one top-level menu item (the heading) + its children
// (the links). Admin-managed via the Menu Builder (FOOTER location); there is
// no hardcoded district/section list here.
type FooterLink = { name: string; href: string };
type FooterColumn = { heading: string; links: FooterLink[] };

// Resolve a menu item target to a footer href (mirrors the header resolver).
function footerHref(t: any): string {
  if (!t) return "#";
  if (t.type === "CATEGORY") return categoryHref(t.categorySlug);
  if (t.type === "DISTRICT") return `/${t.districtSlug}`;
  if (t.type === "INTERNAL_URL") return normalizeSectionHref(t.url);
  if (t.type === "EXTERNAL_URL") return t.url;
  if (t.type === "CONTENT" && t.contentSlugCache && t.contentTypeCache) {
    const prefix: Record<string, string> = {
      ARTICLE: "/article", VIDEO: "/video", REEL: "/reel",
      WEB_STORY: "/story", PHOTO_GALLERY: "/gallery", CARTOON: "/cartoon",
    };
    return `${prefix[t.contentTypeCache] || ""}/${t.contentSlugCache}`;
  }
  return "#";
}

// Links that must render as a plain <a> rather than Next <Link>: external
// schemes (http, mailto, tel) and the generated sitemap file.
function isExternalHref(href: string) {
  return /^(https?:|mailto:|tel:)/i.test(href) || href.endsWith(".xml");
}

// Build the footer columns from raw FOOTER menu items. Only columns that have
// links render (guards against a flat / un-reshaped menu painting empty stray
// headings). Shared by the SSR-prop path and the client-fetch fallback.
function buildFooterColumns(items: any[]): FooterColumn[] {
  if (!Array.isArray(items)) return [];
  return items
    .map((it: any) => ({
      heading: it.label,
      links: (Array.isArray(it.children) ? it.children : []).map((c: any) => ({
        name: c.label,
        href: footerHref(c.target),
      })),
    }))
    .filter((col) => col.links.length > 0);
}

export function Footer({ config: initialConfig = {}, footerItems, megaColumns }: FooterProps) {
  const tenant = getTenantConfig();
  const [config, setConfig] = useState(initialConfig);
  // Admin-published FOOTER menu. SSR'd via `footerItems` when provided (no
  // reflow on refresh); otherwise fetched on mount.
  const [columns, setColumns] = useState<FooterColumn[]>(
    footerItems ? buildFooterColumns(footerItems) : [],
  );

  useEffect(() => {
    if (Object.keys(config).length === 0) {
      fetch("/api/config").then((r) => r.json()).then(setConfig).catch(() => {});
    }
    if (footerItems) return; // already rendered from server data
    fetch("/api/menu/footer").then((r) => r.json()).then((data) => {
      const items = Array.isArray(data?.items) ? data.items : [];
      if (items.length === 0) return;
      const cols: FooterColumn[] = items
        .map((it: any) => ({
          heading: it.label,
          links: (Array.isArray(it.children) ? it.children : []).map((c: any) => ({
            name: c.label,
            href: footerHref(c.target),
          })),
        }))
        // Only render columns that actually have links. Guards against a flat
        // (un-reshaped) FOOTER menu painting a row of empty stray headings -
        // the footer degrades to brand + policy links until the menu is nested
        // into heading-with-children columns.
        .filter((col: FooterColumn) => col.links.length > 0);
      setColumns(cols);
    }).catch(() => {});
  }, []);
  return (
    <footer className="bg-gray-900 text-gray-300 mt-16">
      {/* Top Footer */}
      <div className="container-news py-12">
        {/* 6 columns on desktop: brand takes 2, leaving 4 for the nav columns
            (News / Districts / Sections / About & Policies). Was 5, which left
            only 3 slots and pushed the 4th column onto its own row. */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-x-6 gap-y-8">
          {/* Brand */}
          <div className="lg:col-span-2">
            <div className="mb-4 inline-block">
              {config.logo_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={config.logo_url}
                  alt={config.site_title || tenant.name}
                  className="h-10 w-auto object-contain brightness-0 invert"
                  style={{ maxHeight: 44, width: "auto" }}
                />
              ) : config.site_title || tenant.name !== "Rayalaseema News" ? (
                <div className="flex items-center gap-2.5">
                  <div
                    className="flex items-center justify-center text-white font-black text-lg px-2.5 py-1 rounded-xl shadow-sm"
                    style={{ background: "var(--color-brand)" }}
                  >
                    {(config.site_title || tenant.name).split(/\s+/).map((w: string) => w[0]).slice(0, 2).join("").toUpperCase() || "LN"}
                  </div>
                  <div className="flex flex-col">
                    <span className="font-extrabold text-2xl text-white tracking-tight leading-none">
                      {config.site_title || tenant.name}
                    </span>
                    {(config.site_title_local || tenant.nameLocal) && (
                      <span className="text-xs font-semibold text-gray-400 mt-1">
                        {config.site_title_local || tenant.nameLocal}
                      </span>
                    )}
                  </div>
                </div>
              ) : (
                <Image
                  src={tenant.assets.logoHorizontalWhite || "/logo-horizontal-white.webp"}
                  alt={tenant.nameLocal || tenant.name}
                  width={240}
                  height={48}
                  sizes="240px"
                  quality={75}
                  className="h-12 w-auto"
                  style={{ height: 48, width: "auto" }}
                />
              )}
            </div>
            {/* English "who we are" paragraph. Carries the head terms Google
                reads (news / district names / publisher) - admin-editable
                via SiteConfig `footer_about`; the fallback below ships the
                same facts so the block is never empty. */}
            <p className="text-sm text-gray-400 leading-relaxed mb-4">
              {config.footer_about ||
                `${config.publisher_brand_name || tenant.name} is a regional news publication covering ${tenant.name}. We report local politics, crime, agriculture, education, sports, cinema and business with correspondents on the ground.`}
            </p>
            {/* Brand-colored social row with authentic platform branding */}
            <div style={{ display: "flex", gap: 8 }}>
              {[
                { name: "Facebook", configKey: "facebook_url", color: "#1877F2", svg: '<path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>' },
                { name: "Twitter", configKey: "twitter_url", color: "#000000", svg: '<path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>' },
                { name: "Instagram", configKey: "instagram_url", color: "radial-gradient(circle at 30% 107%, #fdf497 0%, #fdf497 5%, #fd5949 45%, #d6249f 60%, #285AEB 90%)", svg: '<path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zM12 16a4 4 0 110-8 4 4 0 010 8zm6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881z"/>' },
                { name: "YouTube", configKey: "youtube_url", color: "#FF0000", svg: '<path d="M23.498 6.186a3.016 3.016 0 00-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 00.502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 002.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 002.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/>' },
                { name: "WhatsApp", configKey: "whatsapp_number", color: "#25D366", svg: '<path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>' },
                { name: "Telegram", configKey: "telegram_url", color: "#229ED9", svg: '<path d="M11.944 0A12 12 0 000 12a12 12 0 0012 12 12 12 0 0012-12A12 12 0 0012 0h-.056zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 01.171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z"/>' },
              ]
                // Only render platforms we actually have. Previously every
                // icon rendered with href="#" when its config key was empty,
                // so the footer shipped dead links (WhatsApp, Telegram,
                // Facebook) that went nowhere.
                .filter((s) => !!config[s.configKey])
                .map((s) => (
                <a
                  key={s.name}
                  href={s.configKey === "whatsapp_number" ? `https://wa.me/${config[s.configKey]}` : config[s.configKey]}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={s.name}
                  style={{ width: 36, height: 36, borderRadius: "50%", background: s.color, display: "flex", alignItems: "center", justifyContent: "center", transition: "transform 0.2s, opacity 0.2s" }}
                  className="hover:opacity-90 hover:scale-110 shadow-sm"
                >
                  <svg width="16" height="16" fill="#fff" viewBox="0 0 24 24" dangerouslySetInnerHTML={{ __html: s.svg }} />
                </a>
              ))}
            </div>

            {/* App download links. Renders only once a store URL is set in
                SiteConfig - the "App Coming Soon" placeholder that used to sit
                here was dead space telling readers nothing. */}
            {(config.android_app_url || config.ios_app_url) && (
              <div className="mt-6">
                <h4 className="text-white font-semibold mb-3 text-sm uppercase tracking-wider">Get the App</h4>
                <div className="flex gap-3 text-sm">
                  {config.android_app_url && (
                    <a href={config.android_app_url} target="_blank" rel="noopener noreferrer" className="text-gray-300 hover:text-white underline">
                      Android
                    </a>
                  )}
                  {config.ios_app_url && (
                    <a href={config.ios_app_url} target="_blank" rel="noopener noreferrer" className="text-gray-300 hover:text-white underline">
                      iPhone
                    </a>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Admin-managed nav columns (FOOTER menu) - districts, sections, and
              links are ALL driven by the Menu Builder. Nothing hardcoded. */}
          {columns.map((col, ci) => (
            <div key={ci}>
              {/* No font-telugu here: footer labels are English keyword anchor
                  text (see apps/admin/scripts/englishify-footer-menu.ts). */}
              <h4 className="text-white font-semibold mb-4 text-sm uppercase tracking-wider">
                {col.heading}
              </h4>
              <ul className="space-y-2 text-sm">
                {col.links.map((link, li) => (
                  <li key={li}>
                    {isExternalHref(link.href) ? (
                      <a
                        href={link.href}
                        className="hover:text-white transition-colors"
                        {...(/^https?:/i.test(link.href) ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                      >
                        {link.name}
                      </a>
                    ) : (
                      <Link href={link.href} className="hover:text-white transition-colors">
                        {link.name}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* Mega-footer (Eenadu anatomy #10): every district + every category
            from every page - crawl insurance independent of the Menu Builder.
            Server-provided; absent on client-only pages, which is fine. */}
        {megaColumns && megaColumns.length > 0 && (
          <div className="border-t border-gray-800 mt-6 pt-6" style={{ display: "grid", gap: 24 }}>
            {megaColumns.map((col) => (
              <div key={col.heading}>
                <h4 className="text-white font-semibold mb-3 text-sm uppercase tracking-wider">{col.heading}</h4>
                <div style={{ display: "flex", flexWrap: "wrap", columnGap: 18, rowGap: 6 }}>
                  {col.links.map((l) => (
                    <Link key={l.href} href={l.href} className="hover:text-white transition-colors" style={{ fontSize: 13 }}>
                      {l.name}
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Publisher / contact strip. Every line is SiteConfig-driven and hides
          when its key is empty, so nothing renders as a blank label. This is
          the E-E-A-T block Google News + AdSense reviewers look for: who
          publishes this, where from, and how to reach the desk. */}
      <div className="border-t border-gray-800">
        <div className="container-news py-6 grid grid-cols-1 md:grid-cols-3 gap-6 text-xs text-gray-400">
          <div>
            <h4 className="text-white font-semibold mb-2 text-xs uppercase tracking-wider">Publisher</h4>
            {config.publisher_legal_name && <p>{config.publisher_legal_name}</p>}
            {config.contact_address && <p className="mt-1 leading-relaxed">{config.contact_address}</p>}
            {config.publisher_rni && <p className="mt-1">RNI: {config.publisher_rni}</p>}
            {config.publisher_gst && <p>GSTIN: {config.publisher_gst}</p>}
          </div>

          <div>
            <h4 className="text-white font-semibold mb-2 text-xs uppercase tracking-wider">Editorial</h4>
            {config.editorial_email && (
              <p>
                News desk &amp; corrections:{" "}
                <a href={`mailto:${config.editorial_email}`} className="footer-contact-link">{config.editorial_email}</a>
              </p>
            )}
            {config.contact_email && (
              <p className="mt-1">
                General:{" "}
                <a href={`mailto:${config.contact_email}`} className="footer-contact-link">{config.contact_email}</a>
              </p>
            )}
            <p className="mt-1">
              <Link href="/corrections-policy" className="text-gray-300 hover:text-white">Report a correction</Link>
              {" · "}
              <Link href="/grievance" className="text-gray-300 hover:text-white">Grievance Redressal</Link>
            </p>
          </div>

          <div>
            <h4 className="text-white font-semibold mb-2 text-xs uppercase tracking-wider">Advertising</h4>
            {config.ads_email && (
              <p>
                <a href={`mailto:${config.ads_email}`} className="footer-contact-link">{config.ads_email}</a>
              </p>
            )}
            {config.contact_phone && (
              <p className="mt-1">
                <a href={`tel:${config.contact_phone.replace(/\s+/g, "")}`} className="footer-contact-link">{config.contact_phone}</a>
              </p>
            )}
            <p className="mt-1">
              <Link href="/ethics-policy" className="text-gray-300 hover:text-white">Code of Ethics</Link>
              {" · "}
              <Link href="/ownership" className="text-gray-300 hover:text-white">Ownership &amp; Funding</Link>
            </p>
          </div>
        </div>
      </div>

      {/* Bottom Footer */}
      <div className="border-t border-gray-800">
        <div className="container-news py-5 flex flex-col md:flex-row items-center justify-between gap-3 text-xs text-gray-500">
          <p>
            &copy; {new Date().getFullYear()}{" "}
            {config.publisher_legal_name || tenant.organization.legalName || "LumioVex Media"}. All rights reserved.
          </p>
          <p>
            Developed by{" "}
            {config.developer_url ? (
              <a href={config.developer_url} target="_blank" rel="noopener noreferrer" style={{ color: "#ccc" }}>
                {config.developer_name || "LumioVex"}
              </a>
            ) : (
              <span style={{ color: "#ccc" }}>{config.developer_name || "LumioVex"}</span>
            )}
          </p>
        </div>
        {/* Site-wide archive link. Not a Menu Builder row on purpose: this is
            structural crawl plumbing, not editorial navigation, and it must be
            present on every page for the back catalogue to stay reachable.
            Measured 2026-08-09: 74% of articles were linked from nowhere. */}
        <div className="container-news pb-3 text-xs">
          <Link href="/archive" className="text-gray-400 hover:text-white underline">
            వార్తల ఆర్కైవ్ · News Archive
          </Link>
        </div>
        <div className="container-news pb-5 text-[11px] text-gray-600 leading-relaxed">
          Content on {config.publisher_brand_name || tenant.name} is copyright protected. Copying,
          reproduction or re-use of any content, in whole or in part, without the written consent of{" "}
          {config.publisher_legal_name || tenant.organization.publisherName} is prohibited and legally
          actionable. This publication follows its published{" "}
          <Link href="/ethics-policy" className="text-gray-500 hover:text-gray-300 underline">Code of Ethics</Link>{" "}
          and{" "}
          <Link href="/corrections-policy" className="text-gray-500 hover:text-gray-300 underline">Corrections Policy</Link>.
        </div>
      </div>
    </footer>
  );
}
