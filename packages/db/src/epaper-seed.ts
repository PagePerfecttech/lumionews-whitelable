// Canonical e-paper templates (31 broadsheet edition):
//   1  FRONT
//   8  DISTRICT
//   2  STATE   (Andhra Pradesh, Telangana)
//   2  WORLD   (National, International)
//  12  TOPICAL SECTIONS (Politics, Business, Sports, Cinema, Movie Reviews,
//                       Editorial, Vasundhara, Hai Bujji, Sunday Magazine,
//                       Education, Health, Jobs)
//   3  UTILITY (Mandi/markets, Panchangam/horoscope, Weather)
//   1  CLASSIFIEDS + Real Estate
//   2  MISC   (Obituaries/Cartoons)

import { prisma as defaultPrisma } from "./index";

export type BlockType =
  | "masthead"
  | "section-band"
  | "lead"
  | "major"
  | "secondary"
  | "brief"
  | "image"
  | "ad"
  | "text"
  | "story-jump";

export interface Block {
  id: string;
  type: BlockType;
  x: number;
  y: number;
  w: number;
  h: number;
  slotFilter?: {
    categorySlug?: string;
    districtSlug?: string;
    minImages?: number;
    minWords?: number;
    maxWords?: number;
    breaking?: boolean;
  };
  text?: string;
  style?: { imagePosition?: "top" | "left" | "right" | "none" } & Record<string, unknown>;
}

export interface TemplateSpec {
  slug: string;
  name: string;
  type: "FRONT" | "DISTRICT" | "SECTION" | "BACK";
  defaultLabel?: string;
  fillRules?: Record<string, unknown>;
  layout: { blocks: Block[] };
  sortOrder: number;
}

const frontPage: TemplateSpec = {
  slug: "front",
  name: "Front Page",
  type: "FRONT",
  defaultLabel: "ముఖ్యాంశాలు",
  sortOrder: 1,
  layout: {
    blocks: [
      { id: "mh", type: "masthead", x: 0, y: 0, w: 12, h: 3 },
      { id: "lead", type: "lead", x: 0, y: 3, w: 6, h: 9, slotFilter: { minImages: 1 } },
      { id: "maj-mid", type: "major", x: 6, y: 3, w: 2, h: 4 },
      { id: "maj-1", type: "major", x: 8, y: 3, w: 4, h: 4, slotFilter: { minImages: 1 } },
      { id: "sec-mid", type: "secondary", x: 6, y: 7, w: 2, h: 5 },
      { id: "maj-2", type: "major", x: 8, y: 7, w: 4, h: 5, slotFilter: { minImages: 1 } },
      { id: "ad-mid", type: "ad", x: 0, y: 12, w: 12, h: 2 },
      { id: "sec-h1", type: "secondary", x: 0, y: 14, w: 4, h: 3, style: { imagePosition: "none" } },
      { id: "sec-h2", type: "secondary", x: 4, y: 14, w: 4, h: 3, style: { imagePosition: "none" } },
      { id: "sec-h3", type: "secondary", x: 8, y: 14, w: 4, h: 3, style: { imagePosition: "none" } },
      { id: "sec-1", type: "secondary", x: 0, y: 17, w: 3, h: 5 },
      { id: "sec-2", type: "secondary", x: 3, y: 17, w: 3, h: 5 },
      { id: "sec-3", type: "secondary", x: 6, y: 17, w: 3, h: 5 },
      { id: "sec-4", type: "secondary", x: 9, y: 17, w: 3, h: 5 },
      { id: "br-1", type: "brief", x: 0, y: 22, w: 4, h: 2 },
      { id: "br-3", type: "brief", x: 4, y: 22, w: 4, h: 2 },
      { id: "br-4", type: "brief", x: 8, y: 22, w: 2, h: 4 },
      { id: "ad-r", type: "ad", x: 10, y: 22, w: 2, h: 4 },
      { id: "ad-bl", type: "ad", x: 0, y: 24, w: 4, h: 2 },
      { id: "br-2", type: "brief", x: 4, y: 24, w: 4, h: 2 },
    ],
  },
};

function innerPagePattern(filter: { categorySlug?: string; districtSlug?: string }): Block[] {
  const f = Object.keys(filter).length ? filter : undefined;
  return [
    { id: "band", type: "section-band", x: 0, y: 0, w: 12, h: 1 },
    { id: "lead", type: "lead", x: 0, y: 1, w: 4, h: 9, slotFilter: { ...filter, minImages: 1 } },
    { id: "maj-1", type: "major", x: 4, y: 1, w: 4, h: 5, slotFilter: { ...filter, minImages: 1 } },
    { id: "maj-2", type: "major", x: 8, y: 1, w: 4, h: 4, slotFilter: f },
    { id: "sec-1", type: "secondary", x: 8, y: 5, w: 4, h: 5, slotFilter: f },
    { id: "sec-2", type: "secondary", x: 4, y: 6, w: 4, h: 4, slotFilter: f, style: { imagePosition: "none" } },
    { id: "sec-3", type: "secondary", x: 0, y: 10, w: 3, h: 5, slotFilter: f },
    { id: "sec-4", type: "secondary", x: 3, y: 10, w: 3, h: 5, slotFilter: f },
    { id: "sec-5", type: "secondary", x: 6, y: 10, w: 6, h: 3, slotFilter: f },
    { id: "sec-6", type: "secondary", x: 6, y: 13, w: 6, h: 3, slotFilter: f },
    { id: "sec-7", type: "secondary", x: 0, y: 15, w: 6, h: 3, slotFilter: f, style: { imagePosition: "none" } },
    { id: "sec-8", type: "secondary", x: 6, y: 16, w: 6, h: 3, slotFilter: f },
    { id: "sec-9", type: "secondary", x: 0, y: 18, w: 6, h: 3, slotFilter: f },
    { id: "sec-10", type: "secondary", x: 6, y: 19, w: 6, h: 3, slotFilter: f, style: { imagePosition: "none" } },
    { id: "sec-11", type: "secondary", x: 0, y: 21, w: 6, h: 3, slotFilter: f, style: { imagePosition: "none" } },
    { id: "sec-12", type: "secondary", x: 6, y: 22, w: 6, h: 4, slotFilter: f, style: { imagePosition: "none" } },
    { id: "sec-13", type: "secondary", x: 0, y: 24, w: 6, h: 2, slotFilter: f },
  ];
}

function districtPage(slug: string, nameTe: string, sortOrder: number): TemplateSpec {
  return {
    slug: `district-${slug}`,
    name: `${nameTe} District Page`,
    type: "DISTRICT",
    defaultLabel: `${nameTe} వార్తలు`,
    fillRules: { districtSlug: slug },
    sortOrder,
    layout: {
      blocks: innerPagePattern({ districtSlug: slug }),
    },
  };
}

function sectionPage(
  slug: string,
  nameSlug: string | null,
  name: string,
  label: string,
  sortOrder: number,
  opts: { districtSlug?: string } = {},
): TemplateSpec {
  const fillRules: Record<string, unknown> = {};
  if (nameSlug) fillRules.categorySlug = nameSlug;
  if (opts.districtSlug) fillRules.districtSlug = opts.districtSlug;

  return {
    slug,
    name,
    type: "SECTION",
    defaultLabel: label,
    fillRules: Object.keys(fillRules).length ? fillRules : undefined,
    sortOrder,
    layout: {
      blocks: innerPagePattern({
        ...(nameSlug ? { categorySlug: nameSlug } : {}),
        ...(opts.districtSlug ? { districtSlug: opts.districtSlug } : {}),
      }),
    },
  };
}

const editorialPage: TemplateSpec = {
  slug: "section-editorial",
  name: "Editorial Section",
  type: "SECTION",
  defaultLabel: "సంపాదకీయం",
  fillRules: { categorySlug: "editorial" },
  sortOrder: 70,
  layout: {
    blocks: [
      { id: "band", type: "section-band", x: 0, y: 0, w: 12, h: 2 },
      { id: "lead", type: "lead", x: 0, y: 2, w: 8, h: 16, slotFilter: { categorySlug: "editorial", minWords: 200 } },
      { id: "opinion-1", type: "major", x: 8, y: 2, w: 4, h: 8, slotFilter: { categorySlug: "editorial" } },
      { id: "opinion-2", type: "major", x: 8, y: 10, w: 4, h: 8, slotFilter: { categorySlug: "editorial" } },
      { id: "letters", type: "brief", x: 0, y: 18, w: 6, h: 2, slotFilter: { categorySlug: "reader-letters" } },
      { id: "letters-2", type: "brief", x: 0, y: 20, w: 6, h: 2, slotFilter: { categorySlug: "reader-letters" } },
      { id: "letters-3", type: "brief", x: 0, y: 22, w: 6, h: 2, slotFilter: { categorySlug: "reader-letters" } },
      { id: "letters-4", type: "brief", x: 0, y: 24, w: 6, h: 2, slotFilter: { categorySlug: "reader-letters" } },
      { id: "cartoon", type: "image", x: 6, y: 18, w: 6, h: 8 },
      { id: "ad", type: "ad", x: 0, y: 26, w: 12, h: 4 },
    ],
  },
};

const utilityPage: TemplateSpec = {
  slug: "section-utility",
  name: "Mandi · Panchangam · Weather",
  type: "SECTION",
  defaultLabel: "ఉపయోగకరం",
  sortOrder: 90,
  layout: {
    blocks: [
      { id: "band", type: "section-band", x: 0, y: 0, w: 12, h: 1 },
      { id: "br-1", type: "brief", x: 0, y: 1, w: 6, h: 4 },
      { id: "panch-1", type: "brief", x: 6, y: 1, w: 6, h: 7, slotFilter: { categorySlug: "rasi-phalalu" } },
      { id: "br-2", type: "brief", x: 0, y: 5, w: 6, h: 3 },
      { id: "br-3", type: "brief", x: 0, y: 8, w: 4, h: 3 },
      { id: "br-4", type: "brief", x: 4, y: 8, w: 4, h: 3 },
      { id: "sec-1", type: "secondary", x: 8, y: 8, w: 4, h: 3, style: { imagePosition: "none" } },
      { id: "weather-1", type: "secondary", x: 0, y: 11, w: 6, h: 4, slotFilter: { categorySlug: "weather" }, style: { imagePosition: "none" } },
      { id: "br-5", type: "brief", x: 6, y: 11, w: 6, h: 3 },
      { id: "br-6", type: "brief", x: 6, y: 14, w: 6, h: 3 },
      { id: "br-7", type: "brief", x: 0, y: 15, w: 6, h: 3 },
      { id: "br-8", type: "brief", x: 6, y: 17, w: 6, h: 3 },
      { id: "br-9", type: "brief", x: 0, y: 18, w: 6, h: 3 },
      { id: "br-10", type: "brief", x: 6, y: 20, w: 6, h: 3 },
      { id: "br-11", type: "brief", x: 0, y: 21, w: 6, h: 3 },
      { id: "br-12", type: "brief", x: 6, y: 23, w: 6, h: 3 },
      { id: "br-13", type: "brief", x: 0, y: 24, w: 6, h: 2 },
    ],
  },
};

const classifiedsPage: TemplateSpec = {
  slug: "section-classifieds",
  name: "Classifieds + Real Estate",
  type: "SECTION",
  defaultLabel: "క్లాసిఫైడ్స్",
  sortOrder: 80,
  layout: {
    blocks: [
      { id: "band", type: "section-band", x: 0, y: 0, w: 12, h: 2 },
      { id: "ad-1", type: "ad", x: 0, y: 2, w: 4, h: 9 },
      { id: "ad-2", type: "ad", x: 4, y: 2, w: 4, h: 9 },
      { id: "ad-3", type: "ad", x: 8, y: 2, w: 4, h: 9 },
      { id: "ad-4", type: "ad", x: 0, y: 11, w: 6, h: 8 },
      { id: "ad-5", type: "ad", x: 6, y: 11, w: 6, h: 8 },
      { id: "jobs-1", type: "brief", x: 0, y: 19, w: 6, h: 2, slotFilter: { categorySlug: "jobs" } },
      { id: "jobs-2", type: "brief", x: 0, y: 21, w: 6, h: 2, slotFilter: { categorySlug: "jobs" } },
      { id: "jobs-3", type: "brief", x: 0, y: 23, w: 6, h: 2, slotFilter: { categorySlug: "jobs" } },
      { id: "re-1", type: "brief", x: 6, y: 19, w: 6, h: 2, slotFilter: { categorySlug: "real-estate" } },
      { id: "re-2", type: "brief", x: 6, y: 21, w: 6, h: 2, slotFilter: { categorySlug: "real-estate" } },
      { id: "re-3", type: "brief", x: 6, y: 23, w: 6, h: 2, slotFilter: { categorySlug: "real-estate" } },
      { id: "ad-6", type: "ad", x: 0, y: 25, w: 12, h: 5 },
    ],
  },
};

const DISTRICTS: Array<{ slug: string; nameTe: string }> = [
  { slug: "kurnool", nameTe: "కర్నూలు" },
  { slug: "nandyal", nameTe: "నంద్యాల" },
  { slug: "ananthapuramu", nameTe: "అనంతపురం" },
  { slug: "sri-sathya-sai", nameTe: "శ్రీ సత్యసాయి" },
  { slug: "ysr-kadapa", nameTe: "వై.యస్.ఆర్" },
  { slug: "annamayya", nameTe: "అన్నమయ్య" },
  { slug: "tirupati", nameTe: "తిరుపతి" },
  { slug: "chittoor", nameTe: "చిత్తూరు" },
];

const SECTIONS: Array<{ slug: string; cat: string | null; name: string; label: string; sortOrder: number }> = [
  { slug: "section-navyaseema",       cat: "navyaseema",       name: "Navyaseema",        label: "నవ్యసీమ",            sortOrder: 40 },
  { slug: "section-rayalaseema-ruchulu", cat: "rayalaseema-ruchulu", name: "Rayalaseema Ruchulu (Recipes)", label: "రాయలసీమ రుచులు", sortOrder: 41 },
  { slug: "section-yetteta",          cat: "yetteta",          name: "Yetteta (Humor)",   label: "ఎట్టెట",             sortOrder: 42 },
  { slug: "section-nri",              cat: "nri",              name: "NRI News",          label: "NRI వార్తలు",        sortOrder: 43 },
  { slug: "section-puzzles",          cat: "puzzles",          name: "Puzzles",           label: "పజిల్స్",             sortOrder: 44 },

  { slug: "section-andhra-pradesh",   cat: "andhra-pradesh",   name: "Andhra Pradesh",    label: "ఆంధ్రప్రదేశ్",         sortOrder: 50 },
  { slug: "section-telangana",        cat: "telangana",        name: "Telangana",         label: "తెలంగాణ",             sortOrder: 51 },
  { slug: "section-national",         cat: "national",         name: "National",          label: "జాతీయం",              sortOrder: 52 },
  { slug: "section-international",    cat: "international",    name: "International",     label: "అంతర్జాతీయం",        sortOrder: 53 },

  { slug: "section-politics",         cat: "politics",         name: "Politics",          label: "రాజకీయాలు",          sortOrder: 60 },
  { slug: "section-business",         cat: "business",         name: "Business",          label: "బిజినెస్",             sortOrder: 61 },
  { slug: "section-sports",           cat: "sports",           name: "Sports",            label: "క్రీడలు",             sortOrder: 62 },
  { slug: "section-cinema",           cat: "entertainment",    name: "Cinema",            label: "సినిమా",              sortOrder: 63 },
  { slug: "section-movie-reviews",    cat: "movie-reviews",    name: "Movie Reviews",     label: "సినిమా రివ్యూలు",     sortOrder: 64 },
  { slug: "section-technology",       cat: "technology",       name: "Technology",        label: "టెక్నాలజీ",          sortOrder: 65 },
  { slug: "section-education",        cat: "education",        name: "Education",         label: "విద్య",                sortOrder: 66 },
  { slug: "section-health",           cat: "health",           name: "Health",            label: "ఆరోగ్యం",             sortOrder: 67 },
  { slug: "section-jobs",             cat: "jobs",             name: "Jobs",              label: "ఉద్యోగాలు",           sortOrder: 68 },

  { slug: "section-vasundhara",       cat: "vasundhara",       name: "Vasundhara (Women & Family)", label: "వసుంధర",   sortOrder: 100 },
  { slug: "section-hai-bujji",        cat: "hai-bujji",        name: "Hai Bujji (Kids)",  label: "హాయ్ బుజ్జి",         sortOrder: 101 },
  { slug: "section-sunday-magazine",  cat: "sunday-magazine",  name: "Sunday Magazine",   label: "ఆదివారం మాగజైన్",    sortOrder: 102 },
  { slug: "section-obituaries",       cat: "obituaries",       name: "Obituaries & Birthdays", label: "శ్రద్ధాంజలి",   sortOrder: 103 },
];

export function buildDefaultEpaperTemplates(): TemplateSpec[] {
  const all: TemplateSpec[] = [
    frontPage,
    ...DISTRICTS.map((d, i) => districtPage(d.slug, d.nameTe, 10 + i)),
    ...SECTIONS.map((s) => sectionPage(s.slug, s.cat, s.name, s.label, s.sortOrder)),
    editorialPage,
    utilityPage,
    classifiedsPage,
  ];

  for (const t of all) {
    const band = t.layout.blocks.find((b) => b.type === "section-band");
    if (!band || band.h <= 1) continue;
    const origBottom = band.y + band.h;
    const shift = band.h - 1;
    band.h = 1;
    for (const b of t.layout.blocks) {
      if (b === band) continue;
      if (b.y >= origBottom) b.y -= shift;
    }
  }

  for (const t of all) {
    if (t.slug === "front" || t.slug === "section-classifieds") continue;
    t.layout.blocks = t.layout.blocks.filter((b) => b.type !== "ad");
  }

  return all;
}

export async function seedEpaperTemplates(client?: any) {
  const db = client || defaultPrisma;
  const all = buildDefaultEpaperTemplates();

  // Deactivate any legacy utility templates
  await db.epaperTemplate.updateMany({
    where: { slug: { in: ["section-mandi", "section-panchangam", "section-weather"] } },
    data: { active: false },
  }).catch(() => {});

  let count = 0;
  for (const t of all) {
    await db.epaperTemplate.upsert({
      where: { slug: t.slug },
      update: {
        name: t.name,
        type: t.type,
        defaultLabel: t.defaultLabel,
        fillRules: (t.fillRules ?? null) as any,
        layout: t.layout as any,
        sortOrder: t.sortOrder,
        active: true,
      },
      create: {
        slug: t.slug,
        name: t.name,
        type: t.type,
        defaultLabel: t.defaultLabel,
        fillRules: (t.fillRules ?? null) as any,
        layout: t.layout as any,
        sortOrder: t.sortOrder,
        active: true,
      },
    });
    count++;
  }

  return { success: true, count };
}

