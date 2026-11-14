import { describe, it, expect } from "bun:test";
import { calculateSaaSRevenue, type SaaSAdsConfig } from "@/lib/saas-ads";

describe("SaaS Ads & Revenue Engine", () => {
  it("calculates estimated revenue correctly from CPM and CPC rates", () => {
    const mockConfig: SaaSAdsConfig = {
      enabled: true,
      fallbackEnabled: true,
      revenueCurrency: "INR",
      defaultCpm: 25.0,
      defaultCpc: 2.0,
      globalAdSense: {
        enabled: false,
        publisherId: "",
        autoAds: false,
      },
      ads: [
        {
          id: "ad-1",
          name: "Test Leaderboard",
          position: "LEADERBOARD",
          active: true,
          cpmRate: 30.0, // ₹30 per 1000 views
          cpcRate: 2.5,  // ₹2.5 per click
          impressions: 10000, // Expected CPM revenue: 10 * 30 = 300
          clicks: 100,        // Expected CPC revenue: 100 * 2.5 = 250 -> Total = 550
        },
        {
          id: "ad-2",
          name: "Test Mobile Anchor",
          position: "MOBILE_ANCHOR",
          active: true,
          cpmRate: 40.0,
          cpcRate: 3.0,
          impressions: 5000,  // Expected CPM revenue: 5 * 40 = 200
          clicks: 50,         // Expected CPC revenue: 50 * 3 = 150 -> Total = 350
        },
      ],
    };

    const metrics = calculateSaaSRevenue(mockConfig);

    expect(metrics.totalImpressions).toBe(15000);
    expect(metrics.totalClicks).toBe(150);
    expect(metrics.ctr).toBe(1.0); // (150 / 15000) * 100 = 1.0%
    expect(metrics.estimatedRevenue).toBe(900.0); // 550 + 350 = 900
    expect(metrics.currency).toBe("INR");
    expect(metrics.activeAdsCount).toBe(2);

    expect(metrics.breakdownByPosition.LEADERBOARD.revenue).toBe(550);
    expect(metrics.breakdownByPosition.MOBILE_ANCHOR.revenue).toBe(350);
  });

  it("handles zero impressions and clicks gracefully without NaN", () => {
    const mockConfig: SaaSAdsConfig = {
      enabled: true,
      fallbackEnabled: true,
      revenueCurrency: "INR",
      defaultCpm: 25.0,
      defaultCpc: 2.0,
      globalAdSense: {
        enabled: false,
        publisherId: "",
        autoAds: false,
      },
      ads: [
        {
          id: "ad-new",
          name: "New Ad",
          position: "LEADERBOARD",
          active: true,
          cpmRate: 25.0,
          cpcRate: 2.0,
          impressions: 0,
          clicks: 0,
        },
      ],
    };

    const metrics = calculateSaaSRevenue(mockConfig);

    expect(metrics.totalImpressions).toBe(0);
    expect(metrics.totalClicks).toBe(0);
    expect(metrics.ctr).toBe(0);
    expect(metrics.estimatedRevenue).toBe(0);
    expect(isNaN(metrics.ctr)).toBe(false);
  });
});
