"use client";

import "@/styles/header.css";
import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { SearchBar } from "./search-bar";
import { categoryHref, normalizeSectionHref } from "@/lib/category-href";
import { EPAPER_URL } from "@/lib/epaper-url";
import { Button } from "@/components/ui/button";
import { getTenantConfig } from "@rayalaseema/config";
import { LiveTVTrigger } from "./live-tv-trigger";
import { tenantPublicHref } from "@/lib/tenant-links";

// Nav items are admin-managed via the Menu Builder (HEADER location) - there is
// NO hardcoded menu here. The only constant is Home, which always leads the bar;
// every other item comes from the published menu fetched in the effect below.
type NavItem = { name: string; slug: string; isHome?: boolean; isDropdown?: boolean };
const HOME_ITEM: NavItem = { name: "హోమ్", slug: "/", isHome: true };

// Resolve a menu item target to the href the renderer puts on the link. NONE
// (label-only dropdown/heading) has no destination, so it returns "#".
function resolveNavHref(t: any): string {
  if (!t) return "#";
  if (t.type === "CATEGORY") return categoryHref(t.categorySlug);
  // DISTRICT hubs serve at the bare root slug (/kurnool).
  if (t.type === "DISTRICT") return `/${t.districtSlug}`;
  // INTERNAL_URL items persist legacy /category|/district paths; the sections
  // now live at the bare slug, so normalize on render.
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

// Resolve a CHILD item's href relative to its parent. When the parent is an
// internal/district section hub (e.g. /kurnool) AND the child is an INTERNAL_URL
// (e.g. /adoni), the child nests under the parent → /kurnool/adoni (the nested
// constituency hub). An eponymous child (its link equals the parent hub) or any
// other child type keeps its own canonical URL.
function resolveChildNavHref(parentTarget: any, childTarget: any): string {
  const childHref = resolveNavHref(childTarget);
  const parentIsSectionHub = parentTarget?.type === "INTERNAL_URL" || parentTarget?.type === "DISTRICT";
  if (parentIsSectionHub && childTarget?.type === "INTERNAL_URL" && childHref.startsWith("/")) {
    const parentHref = resolveNavHref(parentTarget); // /kurnool
    if (parentHref && parentHref !== "#") {
      if (childHref === parentHref) return parentHref; // eponymous → hub, not /kurnool/kurnool
      return `${parentHref.replace(/\/+$/, "")}${childHref}`;
    }
  }
  return childHref;
}

// Build the section sub-nav (secondary header) from an eye-on top item's nested
// children. The item that links back to the hub renders as a home icon.
function buildSecondaryNav(items: any[], parentTarget: any): NavItem[] {
  if (!Array.isArray(items)) return [];
  const parentHref = resolveNavHref(parentTarget);
  return items
    .map((it) => {
      const slug = resolveChildNavHref(parentTarget, it.target);
      const isHome = !!parentHref && parentHref !== "#" && slug === parentHref;
      return { name: it.label as string, slug, isHome };
    })
    .filter((x) => x.name && x.slug && x.slug !== "#");
}

// Mobile bottom-sheet nav, driven by the MOBILE menu location (independent of
// HEADER). Split into the district chip row + the category grid.
type MobileLink = { name: string; href: string };
type MobileNav = { districts: MobileLink[]; categories: MobileLink[] };

// Map the MOBILE menu items into the two drawer sections. Column shape (top
// items with children) → first column is districts, the rest are categories.
// Flat shape (no nesting) → INTERNAL_URL items are districts, everything else a
// category. Returns null when there's nothing to show so the caller can fall
// back to the HEADER-derived split.
function buildMobileNav(items: any[]): MobileNav | null {
  if (!Array.isArray(items) || items.length === 0) return null;
  const columns = items.filter((it) => Array.isArray(it.children) && it.children.length > 0);
  if (columns.length > 0) {
    // Child hrefs nest under their parent hub (e.g. /kurnool/adoni); see resolveChildNavHref.
    const toLinks = (col: any): MobileLink[] => col.children.map((c: any) => ({ name: c.label, href: resolveChildNavHref(col.target, c.target) }));
    return {
      districts: toLinks(columns[0]),
      categories: columns.slice(1).flatMap((col) => toLinks(col)),
    };
  }
  const districts: MobileLink[] = [];
  const categories: MobileLink[] = [];
  for (const it of items) {
    const link = { name: it.label, href: resolveNavHref(it.target) };
    if (it.target?.type === "DISTRICT" || it.target?.type === "INTERNAL_URL") districts.push(link);
    else if (it.target?.type !== "NONE") categories.push(link);
  }
  if (districts.length === 0 && categories.length === 0) return null;
  return { districts, categories };
}

const DEFAULT_TOP_NAV: NavItem[] = [
  HOME_ITEM,
  { name: "ఆంధ్రప్రదేశ్", slug: "/andhra-pradesh" },
  { name: "తెలంగాణ", slug: "/telangana" },
  { name: "రాజకీయాలు", slug: "/politics" },
  { name: "జాతీయం", slug: "/national" },
  { name: "సినిమా", slug: "/entertainment" },
  { name: "క్రీడలు", slug: "/sports" },
  { name: "బిజినెస్", slug: "/business" },
  { name: "భక్తి", slug: "/devotional" },
  { name: "ఈ-పేపర్", slug: "/epaper" },
  { name: "రాశి ఫలాలు", slug: "/horoscope" },
];

// Transform raw HEADER menu items into the inline nav + dropdown the bar
// renders. Used both for the server-passed initial menu (no flash) and the
// client-fetch fallback. Home always leads; a top item WITH children becomes
// the single dropdown (its label drives the trigger).
function buildHeaderNav(items: any[]): { top: NavItem[]; drop: NavItem[] } {
  if (!Array.isArray(items) || items.length === 0) {
    return { top: DEFAULT_TOP_NAV, drop: [] };
  }
  const top: NavItem[] = [HOME_ITEM];
  const drop: NavItem[] = [];
  let hasDropdown = false;
  let dropdownLabel = "";
  for (const it of items) {
    // ONLY a Heading (NONE target, e.g. "మరిన్ని") feeds the dropdown. Section
    // items (district/category/internal) are ALWAYS plain top-level links; their
    // children are the section's secondary sub-nav (rendered by SiteHeader when
    // the eye is on), never dropdown entries. So toggling a district's secondary
    // off just hides its constituencies - it never dumps them into "మరిన్ని".
    const isHeadingDropdown = it.target?.type === "NONE" && Array.isArray(it.children) && it.children.length > 0;
    if (isHeadingDropdown) {
      hasDropdown = true;
      if (!dropdownLabel) dropdownLabel = it.label;
      for (const c of it.children) drop.push({ name: c.label, slug: resolveChildNavHref(it.target, c.target) });
    } else {
      top.push({ name: it.label, slug: resolveNavHref(it.target) });
    }
  }
  if (hasDropdown) top.push({ name: `${dropdownLabel || "మరిన్ని"} ❯`, slug: "#", isDropdown: true });
  return { top, drop };
}

interface HeaderProps {
  config?: Record<string, string>;
  breakingNews?: { id: string; text: string }[];
  // Server-fetched menus (SiteHeader passes these). When present the nav is
  // rendered from the initial HTML - no empty-flash, always the current
  // published order. Omitted on client-only pages, which fall back to the
  // mount fetch below.
  headerItems?: any[];
  mobileItems?: any[];
  // Section sub-nav (the matched section item's nested children) + its parent
  // target (so child links nest, e.g. /kurnool/adoni) + sticky flag. SiteHeader
  // resolves which section the current page belongs to and passes these.
  secondaryItems?: any[];
  secondaryParentTarget?: any;
  secondarySticky?: boolean;
  // Optional pre-rendered live-data strip. Pages that pass <MarketTickerServer />
  // here get a server-rendered bar with zero client-side flash; pages that
  // omit it fall back to the legacy <MarketTicker /> below (data fetched in
  // useEffect, ~300ms empty-bar moment on refresh).
  tickerSlot?: React.ReactNode;
  // Pre-rendered masthead ad (server component MastheadAdSlot). When
  // provided, replaces the inline AdSense fallback below so DB ads (admin-
  // created at /ads with position=LEADERBOARD) take priority over AdSense.
  mastheadAdSlot?: React.ReactNode;
  enableEpaper?: boolean;
  tenantPrefix?: string;
}

export function Header({ config: initialConfig = {}, breakingNews: initialBreaking = [], mastheadAdSlot, headerItems, mobileItems, secondaryItems, secondaryParentTarget, secondarySticky, enableEpaper = true, tenantPrefix = "" }: HeaderProps) {
  const tenant = getTenantConfig();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [config, setConfig] = useState(initialConfig);
  const effectivePrefix = tenantPrefix || config.tenant_prefix || "";
  const ph = (p: string) => tenantPublicHref(p, effectivePrefix);
  const [breakingNews, setBreakingNews] = useState(initialBreaking);
  const [tickerPaused, setTickerPaused] = useState(false);
  // Spec #3 E1 (#183) - admin-published HEADER menu. When SiteHeader passes
  // `headerItems` (server-fetched), the nav renders from the initial HTML with
  // zero flash and the current published order. On client-only pages that prop
  // is absent and we fall back to fetching on mount.
  const ssrNav = headerItems && headerItems.length ? buildHeaderNav(headerItems) : null;
  const [adminTop, setAdminTop] = useState<NavItem[]>(ssrNav ? ssrNav.top : [HOME_ITEM]);
  const [adminDrop, setAdminDrop] = useState<NavItem[]>(ssrNav ? ssrNav.drop : []);
  // MOBILE menu for the bottom-sheet drawer - SSR'd when passed, else fetched.
  const [mobileNav, setMobileNav] = useState<MobileNav | null>(
    mobileItems ? buildMobileNav(mobileItems) : null,
  );
  const fetchedRef = useRef(false);
  const pathname = usePathname();
  // True when this nav item maps to the current URL. Home matches only "/";
  // other items match exactly OR are a path prefix (so /district/kurnool/foo
  // still highlights "కర్నూలు").
  const isActive = (slug: string) => {
    const cleanPath =
      effectivePrefix && pathname.startsWith(effectivePrefix)
        ? pathname.slice(effectivePrefix.length) || "/"
        : pathname;
    if (slug === "/") return cleanPath === "/";
    return cleanPath === slug || cleanPath.startsWith(`${slug}/`);
  };

  useEffect(() => {
    // Guard against StrictMode double-invocation + accidental re-fetch from prop change
    if (fetchedRef.current) return;
    fetchedRef.current = true;
    if (breakingNews.length === 0) {
      fetch("/api/breaking-news").then((r) => r.json()).then((data) => {
        if (Array.isArray(data)) setBreakingNews(data.map((b: any) => ({ id: b.id, text: b.headline || b.text })));
      }).catch(() => { });
    }
    if (Object.keys(config).length === 0) {
      fetch("/api/config").then((r) => r.json()).then(setConfig).catch(() => { });
    }
    // Fallback for client-only pages (no SSR menu prop): fetch the HEADER menu
    // on mount. Pages rendered through SiteHeader already have `headerItems`,
    // so they skip this and never flash.
    if (!headerItems) {
      fetch("/api/menu/header").then((r) => r.json()).then((data) => {
        const items = Array.isArray(data?.items) ? data.items : [];
        if (items.length === 0) return;
        const { top, drop } = buildHeaderNav(items);
        setAdminTop(top);
        setAdminDrop(drop);
      }).catch(() => { });
    }
    // MOBILE menu (independent of HEADER) for the bottom-sheet drawer.
    if (!mobileItems) {
      fetch("/api/menu/mobile").then((r) => r.json()).then((data) => {
        const items = Array.isArray(data?.items) ? data.items : [];
        const nav = buildMobileNav(items);
        if (nav) setMobileNav(nav);
      }).catch(() => { });
    }
  }, []);

  // Active nav items come straight from the admin-published HEADER menu (Home
  // is always present; the rest fills in after the fetch resolves).
  const rawMain = adminTop;
  const rawDrop = adminDrop;
  const activeMain = enableEpaper === false ? rawMain.filter((i) => i.slug !== "/epaper" && !i.slug?.startsWith("/epaper")) : rawMain;
  const activeDrop = enableEpaper === false ? rawDrop.filter((i) => i.slug !== "/epaper" && !i.slug?.startsWith("/epaper")) : rawDrop;
  // Section sub-nav. Server-resolved + passed as a prop (stable for the page).
  const secondaryNav = secondaryItems ? buildSecondaryNav(secondaryItems, secondaryParentTarget) : [];

  // Mobile drawer sections: prefer the dedicated MOBILE menu; fall back to the
  // HEADER-derived split so the drawer is never blank.
  const mobileDistricts: MobileLink[] = mobileNav
    ? mobileNav.districts
    : activeMain.filter((i) => !i.isDropdown && !i.isHome).map((i) => ({ name: i.name, href: i.slug }));
  const mobileCategories: MobileLink[] = mobileNav
    ? mobileNav.categories
    : activeDrop.map((i) => ({ name: i.name, href: i.slug }));

  // ⌘K / Ctrl+K opens the search palette - canonical shadcn behaviour.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <>
      <header className="bg-white dark:bg-slate-900 border-b border-gray-100 dark:border-slate-800 transition-colors">
        {/* Breaking News Ticker - 40px-tall row. Inner children share the
          parent's height via items-center + height: 100%, so the BREAKING
          badge and the ticker line up perfectly with no extra padding gap
          above or below the bar. Text bumped to 14px to match the taller
          row - 13px looked stranded in a 40px container. */}
        <div style={{ background: "var(--brand-soft)", overflow: "hidden", whiteSpace: "nowrap" as const, height: 40, borderBottom: "1px solid var(--paper-edge, #f3d0d0)" }}>
          <div style={{ display: "flex", alignItems: "center", height: "100%" }}>
            <span className="font-telugu" style={{ background: "var(--color-brand)", color: "#fff", padding: "0 16px", height: "100%", fontSize: 15, fontWeight: 900, lineHeight: 1, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", minWidth: 96, textAlign: "center", whiteSpace: "nowrap" }}>
              బ్రేకింగ్ న్యూస్
            </span>
            <div style={{ overflow: "hidden", flex: 1, height: "100%", display: "flex", alignItems: "center" }}>
              <div
                className="breaking-marquee font-telugu"
                style={{
                  animationDuration: `${Math.max(
                    Number(config.ticker_speed) && Number(config.ticker_speed) >= 50
                      ? Number(config.ticker_speed)
                      : 85,
                    (breakingNews.length || 1) * 14
                  )}s`,
                  animationPlayState: tickerPaused ? "paused" : "running",
                }}
              >
                {/* Two identical copies so the -50% loop is seamless. The second
                  copy is aria-hidden so screen readers announce each headline once.
                  Only render when there are items - otherwise the trailing
                  separators show up as stray dots on an empty ticker. */}
                {breakingNews.length > 0 && [0, 1].map((copy) => (
                  <span key={copy} aria-hidden={copy === 1} style={{ display: "inline-flex", alignItems: "center", flexShrink: 0 }}>
                    {breakingNews.map((item, i) => (
                      <span key={item.id || i} style={{ display: "inline-flex", alignItems: "center" }}>
                        {i > 0 && <span style={{ color: "var(--color-brand)", margin: "0 14px", fontSize: 11 }} aria-hidden="true">●</span>}
                        {/* Was href="#" - ticker items never navigated
                          (owner-reported 2026-08-10). */}
                        <a href={ph(`/breaking-news/${item.id}`)} className="text-gray-900 dark:text-slate-100" style={{ fontSize: 15, fontWeight: 700, lineHeight: 1, textDecoration: "none" }}>
                          {item.text}
                        </a>
                      </span>
                    ))}
                    {/* trailing separator so the join between copies stays even */}
                    <span style={{ color: "var(--color-brand)", margin: "0 14px", fontSize: 11 }} aria-hidden="true">●</span>
                  </span>
                ))}
              </div>
            </div>
            <button
              onClick={() => setTickerPaused((p) => !p)}
              aria-label={tickerPaused ? "Resume ticker" : "Pause ticker"}
              style={{ padding: "6px 10px", background: "none", border: "none", cursor: "pointer", flexShrink: 0 }}
            >
              {tickerPaused ? (
                <svg width="14" height="14" className="fill-gray-700 dark:fill-gray-300" viewBox="0 0 24 24"><path d="M8 5v14l11-7z" /></svg>
              ) : (
                <svg width="14" height="14" className="fill-gray-700 dark:fill-gray-300" viewBox="0 0 24 24"><path d="M6 5h4v14H6zM14 5h4v14h-4z" /></svg>
              )}
            </button>
            <button
              onClick={() => setSearchOpen(!searchOpen)}
              aria-label="Toggle search"
              style={{ padding: "6px 12px", background: "none", border: "none", cursor: "pointer", flexShrink: 0 }}
            >
              <svg width="16" height="16" fill="none" className="stroke-gray-700 dark:stroke-gray-300" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </button>
          </div>
        </div>

        {/* Top price ticker bar removed - gold/silver/platinum, USD→INR and mandi
          prices now live inside the relevant homepage section headers
          (Business, National, Rayalaseema districts). `tickerSlot` is retained
          as an accepted prop for callers but is no longer rendered. */}

        {/* Search panel - slow reveal via framer-motion, shadcn Input inside */}
        <SearchBar open={searchOpen} onClose={() => setSearchOpen(false)} tenantPrefix={effectivePrefix} />

        {/* Masthead - Eenadu style: Logo left, ad center, links right */}
        <div className="container-news">
          <div className="flex items-center py-1.5 gap-4">
            {/* Left: Logo with date BELOW (Eenadu masthead convention).
              Wrapping container is flex-col so the date sits under the wordmark
              instead of beside it with a vertical divider. */}
            <div className="shrink-0 flex flex-col items-start gap-0.5">
              <Link href={ph("/")} className="block">
                {/* PNGs are tiny (165–211 KB) vs the 2.2 MB SVG masthead. Mobile
                  showed the old logo because the heavy SVG either failed to
                  decode or was served from a stale browser cache. The PNG fix
                  guarantees a fresh, light asset; responsive `<picture>` swaps
                  the icon-only square on phones for the full wordmark on
                  tablets+. */}
                {/* Both renderings (icon on phone, wordmark on tablet+) flow
                through next/image so the source PNGs get AVIF/WebP +
                resized variants. The icon and wordmark are separate
                <Image>s with classes that show/hide by breakpoint so
                only one is visible at a time. */}
                {/* The phone icon is above the fold on the viewport that ~90% of
                our readers use, so it is `priority` - lazy-loading it put the
                masthead behind the hero in the request queue and pushed mobile
                LCP out. `sizes` matters as much as the width prop: without it
                Next picked a 640w variant for a 48px slot.

                The desktop wordmark stays lazy on purpose: it is `hidden` below
                md, and marking it priority makes Next emit a preload that the
                phone never uses (it then warns about exactly that). Desktop LCP
                is already 0.7s, so it does not need the hint. */}
                {config.logo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={config.logo_url}
                    alt={config.site_title_local || config.site_title || tenant.name}
                    className="h-12 md:h-20 w-auto object-contain my-auto"
                    style={{ maxHeight: 80, width: "auto" }}
                  />
                ) : (
                  <div className="flex items-center gap-2.5 py-1">
                    <div
                      className="flex items-center justify-center text-white font-black text-xl md:text-2xl px-3 py-1.5 rounded-xl shadow-sm"
                      style={{ background: "var(--color-brand)" }}
                    >
                      {(config.site_title || tenant.name).split(/\s+/).map((w: string) => w[0]).slice(0, 2).join("").toUpperCase() || "LN"}
                    </div>
                    <div className="flex flex-col">
                      <span className="font-extrabold text-2xl md:text-3xl text-gray-900 dark:text-white tracking-tight leading-none">
                        {config.site_title || tenant.name}
                      </span>
                      {(config.site_title_local || tenant.nameLocal) && (
                        <span
                          className="text-xs md:text-sm font-semibold tracking-wide mt-1"
                          style={{ color: "var(--color-brand)" }}
                        >
                          {config.site_title_local || tenant.nameLocal}
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </Link>
              {/* Day + date on ONE line, aligned under the wordmark's first
                Telugu letter "ర" - not under the map-icon at the start of
                the logo. The logo's red map glyph occupies roughly the first
                14% of the wordmark width; padding-left:14% (~44px @ h-16)
                shifts the date row to start where the wordmark text starts. */}
              {/* Date strip - populated client-side after hydration to
              avoid the React #418 mismatch we used to throw on every
              page load (server's Date in IST and client's Date in any
              other timezone would produce different weekday names,
              which React 19 escalates to a hard error). SSR ships
              empty spans; useEffect fills them in. */}
              <ClientDateStrip />
            </div>

            {/* Center: Masthead ad slot. md:flex (was lg:flex) so tablets at
              768px+ also see the leaderboard - they're a meaningful slice
              of Telugu mobile-to-tablet readers and were getting no ad. */}
            <div className="hidden md:flex flex-1 items-center justify-center min-w-0">
              {mastheadAdSlot ?? (
                <div className="masthead-ad-slot">
                  <span className="masthead-ad-placeholder">
                    Advertisement
                    <span className="masthead-ad-placeholder-size">728 × 90</span>
                  </span>
                </div>
              )}
            </div>

            {/* Right: stacked icon-tiles, Eenadu / TV9 masthead style. */}
            <div className="hidden lg:flex flex-col items-end gap-1.5 shrink-0">
              <div className="flex items-center gap-1.5">
                {config.live_tv_enabled !== "false" && (
                  <LiveTVTrigger variant="masthead" />
                )}
                <Link href={ph("/latest-news-list")} className="masthead-tile" aria-label="Latest news">
                  <svg className="size-5" fill="none" stroke="var(--n-700, #374151)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M7 8h10M7 12h10M7 16h6" /></svg>
                  <span className="masthead-tile-label">Latest</span>
                </Link>
                <Link href={ph("/breaking-news")} className="masthead-tile masthead-tile-breaking" aria-label="Breaking news">
                  <svg className="size-5" fill="none" stroke="var(--brand, #E01B1B)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M13 2 4 14h6l-1 8 9-12h-6l1-8z" /></svg>
                  <span className="masthead-tile-label">Breaking</span>
                </Link>
              </div>
              <div className="flex items-center gap-1.5 w-full justify-end">
                {enableEpaper !== false && (
                  <Link href={ph(EPAPER_URL)} className="masthead-tile masthead-tile-epaper flex-1 text-center" aria-label="E-Paper">
                    <svg className="size-4" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M19 20H5a2 2 0 01-2-2V6a2 2 0 012-2h10a2 2 0 012 2v1m2 13a2 2 0 01-2-2V7m2 13a2 2 0 002-2V9a2 2 0 00-2-2h-2" /></svg>
                    <span className="text-[11px] font-bold tracking-[0.08em]">E-PAPER</span>
                  </Link>
                )}
              </div>
            </div>

            {/* Mobile: hamburger */}
            <div className="lg:hidden ml-auto flex items-center gap-1.5">
              {config.live_tv_enabled !== "false" && <LiveTVTrigger />}
              <button
                type="button"
                className="p-2 hover:bg-gray-100 dark:hover:bg-slate-800 text-gray-800 dark:text-slate-200 rounded-lg transition-colors cursor-pointer"
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                aria-label={mobileMenuOpen ? "మెనూ మూసివేయండి" : "మెనూ తెరవండి"}
                aria-expanded={mobileMenuOpen}
                aria-controls="rsn-mobile-menu"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  {mobileMenuOpen ? (
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  ) : (
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                  )}
                </svg>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Navigation Bar - sticky across the page scroll. Lives OUTSIDE <header>
          so its containing block is <body>, otherwise position:sticky would
          stop the moment the (short) header ends. */}
      <nav className="nav-gradient shadow-md relative sticky top-0 z-40">
        <div className="container-news">
          {/* h-10 on the <ul> + items-stretch on flex makes every <li>
              (and its child link/button) fill the full nav-bar height -
              so the active-state bg-white/20 paints the entire row top-
              to-bottom, not just the inline content area. */}
          <ul className="hidden lg:flex items-stretch h-10">
            {activeMain.map((item, i) => (
              // Key by index too: several items (Headings, the "మరిన్ని" trigger)
              // legitimately resolve to "#", so the href alone isn't unique.
              <li key={`${i}-${item.slug}`} className="relative flex">
                {item.isDropdown ? (
                  /* "మరిన్ని" dropdown trigger + panel anchored to this <li> */
                  <>
                    <button
                      onClick={() => setDropdownOpen(!dropdownOpen)}
                      onBlur={() => setTimeout(() => setDropdownOpen(false), 200)}
                      className="flex items-center justify-center px-4 text-[13px] leading-none hover:bg-white/20 transition-colors whitespace-nowrap font-telugu fw-bold"
                      style={{ color: "#fff" }}
                    >
                      {item.name}
                    </button>
                    {dropdownOpen && (
                      <div style={{
                        position: "absolute", right: 0, top: "100%",
                        background: "var(--paper, #fff)", border: "1px solid var(--paper-edge, #e5e7eb)",
                        borderRadius: "0 0 10px 10px",
                        boxShadow: "0 12px 32px rgba(0,0,0,0.18)",
                        zIndex: 50,
                        width: "min(420px, calc(100vw - 24px))",
                        maxWidth: 420,
                        padding: "8px 0",
                      }}>
                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr" }}>
                          {activeDrop.map((dItem, j) => (
                            <Link
                              key={`${j}-${dItem.slug}`}
                              href={ph(dItem.slug)}
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => setDropdownOpen(false)}
                              style={{
                                display: "block", padding: "8px 16px",
                                fontSize: 14, fontWeight: 700, color: "var(--n-900, #333)",
                                textDecoration: "none", borderBottom: "1px solid var(--paper-edge, #f5f5f5)",
                                transition: "all 0.15s",
                              }}
                              className="hover:bg-red-50 dark:hover:bg-slate-800 hover:text-[var(--color-brand)] dark:text-slate-100"
                            >
                              {dItem.name}
                            </Link>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <Link
                    href={ph(item.slug)}
                    className={`flex items-center justify-center px-3 text-[13px] leading-none hover:bg-white/20 transition-colors whitespace-nowrap font-telugu border-r border-white/15 ${isActive(ph(item.slug)) ? "bg-white/20" : ""
                      }`}
                    style={{ color: "#fff" }}
                  >
                    {(item as any).isHome ? (
                      // Sized to match the Telugu text x-height in sibling
                      // links - 22px reads as ~the same visual weight as
                      // "కర్నూలు" / "నంద్యాల" at 13px Noto Sans Telugu, so
                      // the icon no longer looks short next to the words.
                      <svg className="block" width="22" height="22" fill="#fff" viewBox="0 0 24 24" aria-label="Home">
                        <path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z" />
                      </svg>
                    ) : (
                      item.name
                    )}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </div>
      </nav>

      {/* Secondary header (section sub-nav) - same red-gradient style as the
          primary nav, shown below it on a section's pages. Desktop-only. Sticky
          variant pins at top-10 (below the h-10 sticky primary nav); otherwise
          it scrolls away. Rendered only when SiteHeader matched an enabled
          secondary header for the current page. */}
      {secondaryNav.length > 0 && (
        <nav className={`nav-gradient shadow-md hidden lg:block border-t border-white/15 ${secondarySticky ? "sticky top-10 z-30" : "relative z-30"}`}>
          <div className="container-news">
            <ul className="flex items-stretch h-10 overflow-x-auto" style={{ scrollbarWidth: "none" }}>
              {secondaryNav.map((item, i) => (
                <li key={`sec-${i}-${item.slug}`} className="relative flex">
                  <Link
                    href={ph(item.slug)}
                    className={`flex items-center justify-center px-3 text-[13px] leading-none hover:bg-white/20 transition-colors whitespace-nowrap font-telugu border-r border-white/15 ${isActive(ph(item.slug)) ? "bg-white/20" : ""
                      }`}
                    style={{ color: "#fff" }}
                  >
                    {item.isHome ? (
                      <svg className="block" width="20" height="20" fill="#fff" viewBox="0 0 24 24" aria-label="Home">
                        <path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z" />
                      </svg>
                    ) : (
                      item.name
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </nav>
      )}

      {/* Mobile Menu - Slides up from bottom like Eenadu */}
      {mobileMenuOpen && (
        <>
          {/* Backdrop */}
          <div
            className="lg:hidden fixed inset-0 bg-black/50 z-40"
            onClick={() => setMobileMenuOpen(false)}
          />
          {/* Menu panel from bottom */}
          <div id="rsn-mobile-menu" role="dialog" aria-modal="true" aria-label="ప్రధాన మెనూ" className="lg:hidden fixed inset-x-0 bottom-0 z-50 bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100 rounded-t-2xl shadow-2xl max-h-[85vh] overflow-y-auto mobile-menu-slide">
            {/* Handle bar */}
            <div className="flex justify-center pt-3 pb-1">
              <div className="w-10 h-1 bg-gray-300 dark:bg-slate-700 rounded-full" />
            </div>

            {/* Close + Title */}
            <div className="flex items-center justify-between px-4 pb-2 border-b border-gray-100 dark:border-slate-800">
              <span className="text-sm font-bold text-gray-800 dark:text-slate-200">మెనూ</span>
              <button onClick={() => setMobileMenuOpen(false)} className="w-8 h-8 flex items-center justify-center rounded-full bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-gray-300">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24"><path d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </div>

            {/* Quick Actions - uniform brand-red tints */}
            <div className={`grid ${config.live_tv_enabled !== "false" ? "grid-cols-5" : "grid-cols-4"} gap-2 p-3 border-b border-gray-100 dark:border-slate-800`}>
              <Link href={ph("/")} onClick={() => setMobileMenuOpen(false)} className="flex flex-col items-center gap-1 p-2 rounded-lg" style={{ background: "var(--color-brand-bg)" }}>
                <svg className="w-5 h-5" style={{ color: "var(--color-brand)" }} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" /></svg>
                <span className="text-[10px] font-bold" style={{ color: "var(--color-brand)" }}>హోమ్</span>
              </Link>
              <Link href={ph("/search")} onClick={() => setMobileMenuOpen(false)} className="flex flex-col items-center gap-1 p-2 rounded-lg" style={{ background: "var(--color-brand-bg)" }}>
                <svg className="w-5 h-5" style={{ color: "var(--color-brand)" }} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><circle cx="11" cy="11" r="8" /><path d="M21 21l-4.35-4.35" /></svg>
                <span className="text-[10px] font-bold" style={{ color: "var(--color-brand)" }}>వెతకండి</span>
              </Link>
              {enableEpaper !== false && (
                <Link href={ph(EPAPER_URL)} onClick={() => setMobileMenuOpen(false)} className="flex flex-col items-center gap-1 p-2 rounded-lg" style={{ background: "var(--color-brand-bg)" }}>
                  <svg className="w-5 h-5" style={{ color: "var(--color-brand)" }} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path d="M19 20H5a2 2 0 01-2-2V6a2 2 0 012-2h10a2 2 0 012 2v1m2 13a2 2 0 01-2-2V7m2 13a2 2 0 002-2V9a2 2 0 00-2-2h-2" /></svg>
                  <span className="text-[10px] font-bold" style={{ color: "var(--color-brand)" }}>ePaper</span>
                </Link>
              )}
              <Link href={ph("/horoscope")} onClick={() => setMobileMenuOpen(false)} className="flex flex-col items-center gap-1 p-2 rounded-lg" style={{ background: "var(--color-brand-bg)" }}>
                <svg className="w-5 h-5" style={{ color: "var(--color-brand)" }} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 3l2.5 5.5L20 9l-4 4 1 6-5-3-5 3 1-6-4-4 5.5-.5L12 3z" /></svg>
                <span className="text-[10px] font-bold" style={{ color: "var(--color-brand)" }}>రాశులు</span>
              </Link>
              {config.live_tv_enabled !== "false" && (
                <LiveTVTrigger variant="drawer" onClickExtra={() => setMobileMenuOpen(false)} />
              )}
            </div>

            {/* Districts - horizontal scroll chips */}
            <div className="px-3 py-2 border-b border-gray-100 dark:border-slate-800">
              <p className="text-[10px] uppercase tracking-wider text-[var(--color-brand)] font-extrabold mb-2">
                {config.regional_label || (config.site_title_local ? `${config.site_title_local} జిల్లాలు` : "ప్రాంతీయ జిల్లాలు")}
              </p>
              <div className="flex gap-2 overflow-x-auto pb-1" style={{ scrollbarWidth: "none" }}>
                {mobileDistricts.map((item, i) => (
                  <Link
                    key={`${item.href}-${i}`}
                    href={ph(item.href)}
                    onClick={() => setMobileMenuOpen(false)}
                    className="shrink-0 px-3 py-1.5 rounded-full bg-gray-100 dark:bg-slate-800 text-xs font-bold text-gray-700 dark:text-gray-200 hover:bg-red-50 dark:hover:bg-red-950/40 hover:text-[var(--color-brand)]"
                  >
                    {item.name}
                  </Link>
                ))}
              </div>
            </div>

            {/* Categories - grid */}
            <div className="px-3 py-2">
              <p className="text-[10px] uppercase tracking-wider text-gray-500 font-extrabold mb-2">విభాగాలు</p>
              <div className="grid grid-cols-3 gap-1.5">
                {mobileCategories.map((item, i) => (
                  <Link
                    key={`${item.href}-${i}`}
                    href={ph(item.href)}
                    onClick={() => setMobileMenuOpen(false)}
                    className="px-3 py-2.5 rounded-lg bg-gray-50 dark:bg-slate-800 text-xs font-bold text-gray-700 dark:text-gray-200 text-center hover:bg-red-50 dark:hover:bg-red-950/40 hover:text-[var(--color-brand)] transition-colors"
                  >
                    {item.name}
                  </Link>
                ))}
              </div>
            </div>

            {/* Bottom safe area - tall enough to clear the fixed mobile-anchor
                ad (the "WE ARE HIRING" banner pinned to the bottom), so the
                last menu items can scroll above it instead of hiding under it. */}
            <div className="h-28" />
          </div>
        </>
      )}

    </>
  );
}

// Day + date strip rendered client-only to avoid SSR/client mismatch
// when the server (Azure VM, IST) computes a different weekday string
// than the visitor's browser. Server emits empty, client fills in
// after mount. Keeps the masthead grid height stable via a
// min-height fallback while the value is null.
function ClientDateStrip() {
  const [mounted, setMounted] = useState(false);
  const [today, setToday] = useState<{ wd: string; full: string } | null>(null);

  useEffect(() => {
    setMounted(true);
    const d = new Date();
    setToday({
      wd: d.toLocaleDateString("te-IN", { weekday: "long" }),
      full: d.toLocaleDateString("te-IN", { day: "numeric", month: "long", year: "numeric" }),
    });
  }, []);

  if (!mounted || !today) {
    return (
      <div
        className="hidden md:flex items-baseline gap-1.5 mt-0.5 self-stretch"
        style={{ minHeight: 20 }}
        aria-hidden="true"
      />
    );
  }

  return (
    <div
      className="hidden md:flex items-baseline gap-1.5 mt-0.5 self-stretch"
      // Flush with the logo's left edge (owner call 2026-08-10) - the old
      // 14% indent aligned it under the wordmark text instead.
      style={{ minHeight: 20 }}
    >
      <span className="text-[13px] font-bold text-gray-900 dark:text-slate-100 leading-tight whitespace-nowrap" style={{ fontFamily: "var(--font-telugu-heading)" }}>
        {today.wd}
      </span>
      <span className="text-[11px] text-gray-400 leading-none">·</span>
      <span className="text-[12px] font-semibold text-gray-600 dark:text-slate-300 leading-tight whitespace-nowrap" style={{ fontFamily: "var(--font-telugu-body)" }}>
        {today.full}
      </span>
    </div>
  );
}
