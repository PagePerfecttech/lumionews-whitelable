export interface TemplatePreset {
  id: "broadsheet" | "digital_first" | "video_hub" | "magazine" | "hyperlocal";
  name: string;
  tag: string;
  description: string;
  idealFor: string;
  badgeColor: string;
  accentColor: string;
  features: string[];
}

export const TEMPLATE_PRESETS: TemplatePreset[] = [
  {
    id: "broadsheet",
    name: "Regional Broadsheet",
    tag: "Traditional & Dense",
    description: "High-density multi-column news grid, district/constituency selector, live mandi/gold prices, ePaper promo, and breaking ticker.",
    idealFor: "Eenadu, Andhra Jyothi, Dainik Jagran style print-heritage dailies",
    badgeColor: "bg-red-500/10 text-red-400 border-red-500/20",
    accentColor: "#DC2626",
    features: [
      "Multi-column compact density",
      "District & constituency dropdowns",
      "Live gold, silver & mandi rates",
      "Prominent E-Paper digital edition hero",
      "Traditional red masthead header",
    ],
  },
  {
    id: "digital_first",
    name: "Digital-First / Viral Media",
    tag: "Modern & Mobile-First",
    description: "Bold full-bleed hero stories, numbered trending top 10 listicle, reels & shorts carousel, card layouts with clean sans-serif typography.",
    idealFor: "The Quint, Vox, The Verge, BuzzFeed, ScoopWhoop style online publications",
    badgeColor: "bg-blue-500/10 text-blue-400 border-blue-500/20",
    accentColor: "#2563EB",
    features: [
      "Large full-width visual hero splash",
      "Top 10 trending counter listicle rail",
      "Full-bleed Reels & video shorts carousel",
      "Clean modern sans-serif fonts",
      "Integrated dark mode switch by default",
    ],
  },
  {
    id: "video_hub",
    name: "Broadcast & Live Video TV",
    tag: "TV & Video Channels",
    description: "Prominent 24/7 Live TV stream banner at top, video bulletins playlist, YouTube shorts grid, and floating picture-in-picture player.",
    idealFor: "TV9, NDTV, Republic TV, BBC News style broadcast and digital channels",
    badgeColor: "bg-purple-500/10 text-purple-400 border-purple-500/20",
    accentColor: "#7C3AED",
    features: [
      "Sticky 24/7 Live TV player at top & PiP mini-player",
      "Direct YouTube video & shorts importer",
      "Video bulletin playlist rails",
      "Urgent breaking news alert ribbon",
      "High-contrast dark-friendly broadcast UI",
    ],
  },
  {
    id: "magazine",
    name: "Editorial & Magazine Longform",
    tag: "Thought Leadership & Opinion",
    description: "Distraction-free reading experience, elegant serif headlines, photo essay banners, columnist spotlights, and deep-dive investigative layouts.",
    idealFor: "The Atlantic, Scroll.in, The Caravan, The Wire style investigative & literary journalism",
    badgeColor: "bg-amber-500/10 text-amber-400 border-amber-500/20",
    accentColor: "#D97706",
    features: [
      "Elegant serif editorial typography",
      "Generous white space & distraction-free reading",
      "Featured columnist & thought-leader avatars",
      "Photo essay and long-read showcases",
      "Inline reader font size adjuster (A- / A / A+)",
    ],
  },
  {
    id: "hyperlocal",
    name: "Hyperlocal & District Portal",
    tag: "Community & Local News",
    description: "Interactive district/mandal map selector, local civic news, municipal alerts, farmer mandi rates, and community bulletin board.",
    idealFor: "City-specific, district portals, local weeklies & community publishers",
    badgeColor: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
    accentColor: "#059669",
    features: [
      "Interactive constituency & mandal drilldown",
      "Farmer market (Mandi) real-time prices",
      "Local municipal alerts & weather radar",
      "WhatsApp 1-tap community sharing button",
      "Community classifieds & announcements",
    ],
  },
];

