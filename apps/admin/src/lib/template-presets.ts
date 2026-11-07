export interface TemplatePreset {
  id: "broadsheet" | "digital_first" | "video_hub" | "magazine" | "hyperlocal";
  name: string;
  tag: string;
  benchmark: string;
  description: string;
  idealFor: string;
  badgeColor: string;
  accentColor: string;
  features: string[];
}

export const TEMPLATE_PRESETS: TemplatePreset[] = [
  {
    id: "broadsheet",
    name: "Eenadu Style (Broadsheet)",
    tag: "Traditional & High Density",
    benchmark: "eenadu.net",
    description: "Classic high-density 3-column newspaper grid, comprehensive district & constituency dropdowns, daily panchangam, mandi rates, and prominent ePaper edition hero.",
    idealFor: "Eenadu, Andhra Jyothi, Dainik Jagran style print-heritage dailies",
    badgeColor: "bg-red-500/10 text-red-500 border-red-500/30",
    accentColor: "#DC2626",
    features: [
      "High-density 3-column print layout",
      "All 59 AP & Telangana district dropdowns",
      "Live gold, silver & mandi agricultural rates",
      "Prominent digital ePaper edition showcase",
      "Traditional crimson red masthead & category badges",
    ],
  },
  {
    id: "video_hub",
    name: "TV9 Style (24x7 Broadcast)",
    tag: "Video & Live Stream First",
    benchmark: "tv9telugu.com",
    description: "Broadcast-first layout with prominent 24/7 Live TV video stream at the top, YouTube bulletins rail, urgent ticker, and floating picture-in-picture player.",
    idealFor: "TV9 Telugu, NTV, ABN, BBC News style broadcast and video news networks",
    badgeColor: "bg-purple-500/10 text-purple-400 border-purple-500/30",
    accentColor: "#E11D48",
    features: [
      "24/7 Live TV stream banner & floating PiP player",
      "Broadcast video bulletin playlist rails",
      "High-contrast dark-friendly TV studio styling",
      "Urgent breaking news alert ribbons",
      "Integrated YouTube video sync & shorts carousel",
    ],
  },
  {
    id: "magazine",
    name: "Sakshi Style (Multimedia Portal)",
    tag: "State Editions & Features",
    benchmark: "sakshi.com",
    description: "Modern hybrid newspaper portal with dual-state tabs separating Andhra Pradesh & Telangana, Sunday magazine longforms, photo essays, and multi-edition ePaper.",
    idealFor: "Sakshi, Namasthe Telangana, The Hindu style multimedia and state-wide newsrooms",
    badgeColor: "bg-sky-500/10 text-sky-400 border-sky-500/30",
    accentColor: "#0284C7",
    features: [
      "Dedicated Andhra Pradesh & Telangana state-edition tabs",
      "Sunday Magazine & longform feature spotlights",
      "Vibrant photo essay & cinema review galleries",
      "Multi-district digital edition switcher",
      "Clean royal blue & crimson editorial palette",
    ],
  },
  {
    id: "digital_first",
    name: "ABP Live Style (Digital-First)",
    tag: "Fast & Mobile-First",
    benchmark: "telugu.abplive.com",
    description: "Fast, modern card layout with bold hero story splash, numbered trending top 10 listicle, swipeable web stories carousel, and mobile-friendly sans-serif typography.",
    idealFor: "ABP Live Telugu, The Quint, ScoopWhoop, Verge style modern digital portals",
    badgeColor: "bg-blue-500/10 text-blue-400 border-blue-500/30",
    accentColor: "#2563EB",
    features: [
      "Full-bleed visual lead cards with badges",
      "Numbered 'ట్రెండింగ్ న్యూస్' (Top 10) counter listicle rail",
      "Swipeable Web Stories & mobile reels carousel",
      "Ultra-clean modern sans-serif typography",
      "Instant 1-tap WhatsApp and social sharing",
    ],
  },
  {
    id: "hyperlocal",
    name: "Hyperlocal & Community Portal",
    tag: "Constituency & Community",
    benchmark: "Local & District Portals",
    description: "Interactive district/mandal map selector, local civic news, municipal alerts, farmer mandi rates, and community announcements.",
    idealFor: "City-specific, district portals, local weeklies & community publishers",
    badgeColor: "bg-emerald-500/10 text-emerald-400 border-emerald-500/30",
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

