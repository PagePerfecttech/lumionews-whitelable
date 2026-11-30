"use client";

import { useState } from "react";
import { AdsManager, type AdRow } from "@/components/ads-manager";
import { SaasAdsManager } from "@/components/saas-ads-manager";
import { Megaphone, DollarSign } from "lucide-react";

export function AdsTabsClient({
  initialAds,
  isPlatformOwner = false,
}: {
  initialAds: AdRow[];
  isPlatformOwner?: boolean;
}) {
  const [activeTab, setActiveTab] = useState<"local" | "saas">("local");

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {isPlatformOwner && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            background: "#fff",
            padding: 6,
            borderRadius: 12,
            border: "1px solid #e2e8f0",
            width: "fit-content",
          }}
        >
          <button
            onClick={() => setActiveTab("local")}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              padding: "8px 18px",
              borderRadius: 8,
              border: "none",
              fontSize: 14,
              fontWeight: 700,
              cursor: "pointer",
              background: activeTab === "local" ? "#0f172a" : "transparent",
              color: activeTab === "local" ? "#fff" : "#64748b",
            }}
          >
            <Megaphone size={16} />
            Local Advertisements
          </button>

          <button
            onClick={() => setActiveTab("saas")}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              padding: "8px 18px",
              borderRadius: 8,
              border: "none",
              fontSize: 14,
              fontWeight: 700,
              cursor: "pointer",
              background: activeTab === "saas" ? "#4f46e5" : "transparent",
              color: activeTab === "saas" ? "#fff" : "#64748b",
            }}
          >
            <DollarSign size={16} />
            SaaS Network Ads
          </button>
        </div>
      )}

      {!isPlatformOwner || activeTab === "local" ? (
        <AdsManager initialAds={initialAds} />
      ) : (
        <SaasAdsManager />
      )}
    </div>
  );
}
