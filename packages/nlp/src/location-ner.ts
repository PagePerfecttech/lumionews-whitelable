// Spec #4 G1 (#231) - Location NER detector.
//
// Dictionary-based exact-token matcher across the District / Constituency /
// Mandal gazetteer. Designed to be cheap (a single pass per article body)
// and deterministic; no ML model + no external API. Accuracy bar per spec:
// 95% on a 100-article test set, which is feasible with a clean gazetteer
// because location names are proper nouns + distinctive in Telugu/English.
//
// Confidence rules:
//   HIGH    - match falls inside the headline OR the first 100 chars of body
//   MEDIUM  - match falls in chars 100..600 (the "lede" band)
//   LOW     - match falls anywhere later in the body
//
// Disambiguation:
//   - Same name appears at multiple location levels (e.g. "Nandyal" is a
//     District AND a Constituency). Pick the MORE-SPECIFIC level (Mandal >
//     Constituency > District) when both are mentioned in the same article.
//   - Same name across multiple sibling entities (e.g. two "Kondapuram"
//     mandals in different districts). Pick the one whose parent district
//     or constituency is ALSO mentioned in the article; fall back to first
//     match by character offset.
//
// The detector does NOT mutate Prisma directly - the caller (admin publish
// hook in G2 #232) takes the NerResult + writes ContentLocation rows. This
// keeps the package portable and testable in isolation.

import type { LocationEntry, LocationMention, NerResult, Confidence, LocationKind } from "./types";

export interface DetectArgs {
  /** Article headline. Title-matches always get HIGH confidence. */
  title: string;
  /** Article body - plain text OR HTML. We strip HTML tags before scanning. */
  body: string;
  /** Gazetteer fed from the District/Constituency/Mandal Prisma tables. */
  gazetteer: LocationEntry[];
  /** Optional category slug of the article (e.g. "entertainment", "tollywood", "bollywood") */
  categorySlug?: string;
  /** When true, suppresses location tagging when matched terms are movie titles or film entities */
  isEntertainment?: boolean;
}

const KIND_RANK: Record<LocationKind, number> = {
  MANDAL: 3,
  CONSTITUENCY: 2,
  DISTRICT: 1,
};

const ENTERTAINMENT_CATEGORIES = new Set([
  "entertainment",
  "cinema",
  "tollywood",
  "bollywood",
  "hollywood",
  "south-cinema",
  "ott",
  "movie-reviews",
]);

const CINEMA_CONTEXT_RE = /(?:సినిమా|మూవీ|చిత్రం|చిత్రంలో|డైరెక్టర్|దర్శకుడు|హీరో|నటుడు|నటి|హీరోయిన్|ట్రైలర్|టీజర్|పాట|సాంగ్|రివ్యూ|సమీక్ష|బాక్సాఫీస్|ఓటీటీ|షూటింగ్|ఫస్ట్ లుక్|రిలీజ్|movie|film|cinema|trailer|teaser|song|actor|actress|director|review|box office|ott|first look|release|starring)/i;

const CIVIC_MARKERS_RE = /(?:కలెక్టర్|మున్సిపాలిటీ|పోలీస్|ఎస్పీ|స్టేషన్|ప్రమాదం|కోర్టు|అరెస్ట్|హాస్పిటల్|సర్పంచ్|ఎమ్మెల్యే|ఎంపీ|పంచాయతీ|తహసీల్దార్|ఆర్డీవో|collector|municipality|police|sp|station|accident|court|arrest|hospital|mandal office)/i;

function stripHtml(s: string): string {
  return s.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
}

function bandConfidence(offset: number, titleLen: number): Confidence {
  // The combined "title + body" string is what we scan. Offsets within the
  // title portion (i.e. < titleLen) are HIGH; the first 100 body chars are
  // HIGH; chars 100..600 are MEDIUM; everything later is LOW.
  if (offset < titleLen + 100) return "HIGH";
  if (offset < titleLen + 600) return "MEDIUM";
  return "LOW";
}

function bestConfidence(a: Confidence, b: Confidence): Confidence {
  if (a === "HIGH" || b === "HIGH") return "HIGH";
  if (a === "MEDIUM" || b === "MEDIUM") return "MEDIUM";
  return "LOW";
}

/**
 * Find all dictionary matches for one location's name forms inside `haystack`.
 * Returns first-offset + occurrence-count, or null when no match.
 *
 * Match is whole-word for English (\b on either side) and substring for
 * Telugu (Telugu word boundaries are unreliable across stem variants;
 * substring is conservative enough for proper nouns).
 */
function findMatches(
  haystack: string,
  loc: LocationEntry,
  isEntertainment: boolean,
  hasCivicMarkers: boolean,
): { firstOffset: number; occurrences: number; matched: string } | null {
  const variants = [loc.nameEn, loc.name].filter(Boolean);
  let firstOffset = Infinity;
  let occurrences = 0;
  let matched = "";
  for (const v of variants) {
    if (!v || v.length < 3) continue;
    // English variant: whole-word match (case-insensitive).
    const isEnglish = /^[\x00-\x7f]+$/.test(v);
    const re = isEnglish
      ? new RegExp(`\\b${v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "gi")
      : new RegExp(v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g");
    const matches = [...haystack.matchAll(re)];
    
    for (const m of matches) {
      const matchIdx = m.index ?? 0;
      const windowStart = Math.max(0, matchIdx - 35);
      const windowEnd = Math.min(haystack.length, matchIdx + v.length + 35);
      const localContext = haystack.slice(windowStart, windowEnd);

      // Check if match is enclosed in quotes (e.g. 'అనకాపల్లి', "అనకాపల్లి", ‘అనకాపల్లి’, “అనకాపల్లి”)
      const preChar = haystack.slice(Math.max(0, matchIdx - 2), matchIdx);
      const postChar = haystack.slice(matchIdx + v.length, matchIdx + v.length + 2);
      const isQuoted = /['"‘’“”]/.test(preChar) || /['"‘’“”]/.test(postChar);

      // Check if immediately accompanied by cinema/entertainment terms
      const isCinemaEntity = isQuoted || CINEMA_CONTEXT_RE.test(localContext);

      // If this match is tied to cinema context or the article is entertainment without civic/legal markers, skip
      if ((isCinemaEntity || isEntertainment) && !hasCivicMarkers) {
        continue;
      }

      occurrences++;
      if (matchIdx < firstOffset) {
        firstOffset = matchIdx;
        matched = v;
      }
    }
  }
  if (occurrences === 0) return null;
  return { firstOffset, occurrences, matched };
}

/**
 * Pick the strongest mention to use as the article's primary location.
 * Rules: highest confidence first, then most-specific kind, then earliest
 * offset. Mandal > Constituency > District on ties.
 */
function pickPrimary(mentions: LocationMention[]): LocationMention | null {
  if (mentions.length === 0) return null;
  const ranked = [...mentions].sort((a, b) => {
    const confDiff = confidenceRank(b.confidence) - confidenceRank(a.confidence);
    if (confDiff !== 0) return confDiff;
    const kindDiff = KIND_RANK[b.kind] - KIND_RANK[a.kind];
    if (kindDiff !== 0) return kindDiff;
    return a.firstOffset - b.firstOffset;
  });
  return ranked[0];
}

function confidenceRank(c: Confidence): number {
  return c === "HIGH" ? 3 : c === "MEDIUM" ? 2 : 1;
}

/**
 * Disambiguate sibling collisions: when multiple gazetteer entries share a
 * name (e.g. two mandals named "Kondapuram"), keep the one whose parent
 * (district or constituency) is also mentioned elsewhere in the same text.
 * Falls back to keeping all matches when no parent context exists.
 */
function disambiguate(mentions: LocationMention[], gazetteer: LocationEntry[]): LocationMention[] {
  const byKey = new Map<string, LocationMention[]>();
  for (const m of mentions) {
    const loc = gazetteer.find((g) => g.id === m.locationId);
    if (!loc) continue;
    const key = `${loc.kind}:${loc.nameEn.toLowerCase()}`;
    const arr = byKey.get(key) ?? [];
    arr.push(m);
    byKey.set(key, arr);
  }
  const mentionedDistrictSlugs = new Set(
    mentions
      .map((m) => gazetteer.find((g) => g.id === m.locationId))
      .filter((g): g is LocationEntry => !!g && g.kind === "DISTRICT")
      .map((g) => g.nameEn.toLowerCase()),
  );
  const result: LocationMention[] = [];
  for (const group of byKey.values()) {
    if (group.length === 1) {
      result.push(group[0]);
      continue;
    }
    // Multiple sibling matches - prefer one whose parent district is in the text.
    const preferred = group.find((m) => {
      const loc = gazetteer.find((g) => g.id === m.locationId);
      return loc?.parentDistrictSlug && mentionedDistrictSlugs.has(loc.parentDistrictSlug);
    });
    if (preferred) {
      result.push(preferred);
    } else {
      // Keep the first-occurrence one and drop the others - conservative.
      const earliest = [...group].sort((a, b) => a.firstOffset - b.firstOffset)[0];
      result.push(earliest);
    }
  }
  return result;
}

/**
 * Detect location mentions in an article. Pure function; the caller wires
 * the result into ContentLocation rows.
 */
export function detectLocations(args: DetectArgs): NerResult {
  const title = (args.title || "").trim();
  const body = stripHtml(args.body || "");
  // Combined haystack - title is at offset 0, body starts at title.length+1.
  const haystack = `${title} \n ${body}`;
  const titleLen = title.length + 3; // include the "\n " spacer

  const isEntertainment = Boolean(
    args.isEntertainment ||
    (args.categorySlug && ENTERTAINMENT_CATEGORIES.has(args.categorySlug.toLowerCase()))
  );
  const hasCivicMarkers = CIVIC_MARKERS_RE.test(haystack);

  const all: LocationMention[] = [];
  for (const loc of args.gazetteer) {
    const hit = findMatches(haystack, loc, isEntertainment, hasCivicMarkers);
    if (!hit) continue;
    all.push({
      locationId: loc.id,
      kind: loc.kind,
      confidence: bandConfidence(hit.firstOffset, titleLen),
      matchedTerm: hit.matched,
      firstOffset: hit.firstOffset,
      occurrences: hit.occurrences,
    });
  }

  const disambiguated = disambiguate(all, args.gazetteer);
  // Merge same-location duplicates that the disambiguator allowed (different
  // kinds, e.g. Nandyal-District + Nandyal-Constituency): keep both but make
  // sure confidence reflects the highest band any kind saw.
  const merged = new Map<string, LocationMention>();
  for (const m of disambiguated) {
    const key = `${m.kind}:${m.locationId}`;
    const prev = merged.get(key);
    if (!prev) {
      merged.set(key, m);
    } else {
      merged.set(key, {
        ...prev,
        confidence: bestConfidence(prev.confidence, m.confidence),
        occurrences: prev.occurrences + m.occurrences,
        firstOffset: Math.min(prev.firstOffset, m.firstOffset),
      });
    }
  }
  const mentions = [...merged.values()];
  return {
    mentions,
    primary: pickPrimary(mentions),
  };
}
