import type { Layout, Block } from "@rayalaseema/db";

function makeBlock(type: Block["type"], config: Record<string, any>, idSuffix: string): Block {
  return {
    id: `blk_${idSuffix}`,
    type,
    config,
    mobileVariant: "show",
  } as Block;
}

export function getPresetHomepageLayout(theme = "broadsheet"): Layout {
  const normalized = theme.toLowerCase().trim();

  // 1. ABP Live Style / Digital-First & Viral Media (telugu.abplive.com)
  if (normalized === "digital_first" || normalized === "abp" || normalized === "abplive") {
    return {
      version: 1,
      blocks: [
        makeBlock("AboveFold", {
          districtCount: 8,
          latestCount: 8,
          excludeCategories: ["rasi-phalalu", "weather"],
        }, "abp_af"),
        makeBlock("WebStories", {
          count: 8,
        }, "abp_ws"),
        makeBlock("VideoSection", {
          count: 8,
          featuredOnly: false,
        }, "abp_vs"),
        makeBlock("CinemaBand", {
          leadCount: 1,
          gridCount: 6,
          reviewsCount: 8,
          includeMovieReviews: true,
        }, "abp_cb"),
        makeBlock("SectionBand", {
          brand: "ట్రెండింగ్ న్యూస్",
          brandHref: "/category/politics",
          categorySlug: "politics",
          tabs: [
            { label: "రాజకీయం", href: "/category/politics", categorySlug: "politics" },
            { label: "జాతీయం", href: "/category/national", categorySlug: "national" },
          ],
          leadCount: 1,
          gridCount: 6,
          trendingCount: 6,
          showCartoon: false,
          showScores: false,
        }, "abp_sb_pol"),
        makeBlock("CategoryPair", {
          columns: [
            { title: "క్రీడలు", slug: "sports", leadCount: 1, itemsCount: 4 },
            { title: "బిజినెస్", slug: "business", leadCount: 1, itemsCount: 4 },
          ],
        }, "abp_cp_sports_biz"),
      ],
    };
  }

  // 2. TV9 Style / 24x7 Broadcast & Video First (tv9telugu.com)
  if (normalized === "video_hub" || normalized === "tv9" || normalized === "tv9telugu") {
    return {
      version: 1,
      blocks: [
        makeBlock("VideoSection", {
          count: 10,
          featuredOnly: false,
        }, "tv9_vs_hero"),
        makeBlock("AboveFold", {
          districtCount: 8,
          latestCount: 6,
          excludeCategories: [],
        }, "tv9_af"),
        makeBlock("CinemaBand", {
          leadCount: 1,
          gridCount: 4,
          reviewsCount: 6,
          includeMovieReviews: true,
        }, "tv9_cb"),
        makeBlock("SectionBand", {
          brand: "లైవ్ బులెటిన్స్ & క్రైమ్",
          brandHref: "/category/crime",
          categorySlug: "crime",
          tabs: [
            { label: "క్రైమ్", href: "/category/crime", categorySlug: "crime" },
            { label: "రాజకీయాలు", href: "/category/politics", categorySlug: "politics" },
          ],
          leadCount: 1,
          gridCount: 6,
          trendingCount: 5,
          showCartoon: false,
          showScores: true,
        }, "tv9_sb"),
      ],
    };
  }

  // 3. Sakshi Style / State Editions & Multimedia Magazine (sakshi.com)
  if (normalized === "magazine" || normalized === "sakshi") {
    return {
      version: 1,
      blocks: [
        makeBlock("AboveFold", {
          districtCount: 8,
          latestCount: 6,
          excludeCategories: [],
        }, "sakshi_af"),
        makeBlock("SectionBand", {
          brand: "రాష్ట్రీయం & జాతీయం",
          brandHref: "/category/andhra-pradesh",
          categorySlug: "andhra-pradesh",
          tabs: [
            { label: "ఆంధ్రప్రదేశ్", href: "/category/andhra-pradesh", categorySlug: "andhra-pradesh" },
            { label: "తెలంగాణ", href: "/category/telangana", categorySlug: "telangana" },
            { label: "జాతీయం", href: "/category/national", categorySlug: "national" },
            { label: "రాజకీయాలు", href: "/category/politics", categorySlug: "politics" },
          ],
          leadCount: 1,
          gridCount: 6,
          trendingCount: 4,
          showCartoon: true,
          showScores: false,
        }, "sakshi_sb_states"),
        makeBlock("CinemaBand", {
          leadCount: 1,
          gridCount: 4,
          reviewsCount: 8,
          includeMovieReviews: true,
        }, "sakshi_cb"),
        makeBlock("CategoryPair", {
          columns: [
            { title: "ఆదివారం స్పెషల్", slug: "special-coverage", leadCount: 1, itemsCount: 4 },
            { title: "క్రీడలు", slug: "sports", leadCount: 1, itemsCount: 4 },
          ],
        }, "sakshi_cp"),
        makeBlock("VideoSection", {
          count: 6,
          featuredOnly: false,
        }, "sakshi_vs"),
      ],
    };
  }

  // 4. Hyperlocal Portal
  if (normalized === "hyperlocal") {
    return {
      version: 1,
      blocks: [
        makeBlock("AboveFold", {
          districtCount: 8,
          latestCount: 10,
          excludeCategories: [],
        }, "hl_af"),
        makeBlock("SectionBand", {
          brand: "స్థానిక వార్తలు",
          brandHref: "/category/politics",
          categorySlug: "politics",
          tabs: [],
          leadCount: 1,
          gridCount: 6,
          trendingCount: 6,
          showCartoon: true,
          showScores: false,
        }, "hl_sb"),
        makeBlock("CategoryPair", {
          columns: [
            { title: "రైతు బజార్ / వ్యవసాయం", slug: "business", leadCount: 1, itemsCount: 4 },
            { title: "క్రైమ్", slug: "crime", leadCount: 1, itemsCount: 4 },
          ],
        }, "hl_cp"),
      ],
    };
  }

  // 5. Eenadu Style / Traditional Regional Broadsheet (eenadu.net)
  return {
    version: 1,
    blocks: [
      makeBlock("AdHeaderLeaderboard", { position: "HEADER_LEADERBOARD" }, "bs_ad_hl"),
      makeBlock("AboveFold", {
        districtCount: 8,
        latestCount: 8,
        excludeCategories: ["rasi-phalalu", "weather"],
      }, "bs_af"),
      makeBlock("AdBannerMid", { position: "BANNER_MID" }, "bs_ad_bm"),
      makeBlock("SectionBand", {
        brand: "రాజకీయం",
        brandHref: "/category/politics",
        categorySlug: "politics",
        tabs: [
          { label: "ఆంధ్రప్రదేశ్", href: "/category/andhra-pradesh", categorySlug: "andhra-pradesh" },
          { label: "జాతీయం", href: "/category/national", categorySlug: "national" },
        ],
        leadCount: 1,
        gridCount: 6,
        trendingCount: 5,
        showCartoon: true,
        showScores: false,
      }, "bs_sb_pol"),
      makeBlock("CinemaBand", {
        leadCount: 1,
        gridCount: 4,
        reviewsCount: 8,
        includeMovieReviews: true,
      }, "bs_cb"),
      makeBlock("VideoSection", {
        count: 6,
        featuredOnly: false,
      }, "bs_vs"),
      makeBlock("SectionBand", {
        brand: "క్రీడలు",
        brandHref: "/category/sports",
        categorySlug: "sports",
        tabs: [],
        leadCount: 1,
        gridCount: 6,
        trendingCount: 5,
        showCartoon: false,
        showScores: true,
      }, "bs_sb_sports"),
      makeBlock("CategoryPair", {
        columns: [
          { title: "జాతీయం", slug: "national", leadCount: 1, itemsCount: 4 },
          { title: "వాణిజ్యం", slug: "business", leadCount: 1, itemsCount: 4 },
        ],
      }, "bs_cp_nat_biz"),
      makeBlock("AdLeaderboard", { position: "LEADERBOARD" }, "bs_ad_lb"),
    ],
  };
}

