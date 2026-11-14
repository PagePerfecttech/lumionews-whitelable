"use client";

import { useState } from "react";
import { AdsManager, type AdRow } from "@/components/ads-manager";
import { SaasAdsManager } from "@/components/saas-ads-manager";
import { Megaphone, DollarSign, Sparkles } from "lucide-react";

export function AdsTabsClient({ initialAds }: { initialAds: AdRow[] }) {
  const [activeTab, setActiveTab] = useState<"local" | "saas">("local");

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {/* Tab Switcher */}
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
            transition: "all 0.15s ease",
          }}
        >
          <Megaphone size={16} />
          స్థానిక ప్రకటనలు (Local Ads)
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
            transition: "all 0.15s ease",
          }}
        >
          <DollarSign size={16} />
          SaaS నెట్‌వర్క్ ప్రకటనలు & రాబడి (Revenue Engine)
          <span
            style={{
              fontSize: 10,
              padding: "2px 6px",
              borderRadius: 6,
              background: activeTab === "saas" ? "rgba(255,255,255,0.25)" : "#e0e7ff",
              color: activeTab === "saas" ? "#fff" : "#4338ca",
              fontWeight: 800,
            }}
          >
            NEW
          </span>
        </button>
      </div>

      {/* Tab Contents */}
      {activeTab === "local" ? (
        <AdsManager initialAds={initialAds} />
      ) : (
        <SaasAdsManager />
      )}
    </div>
  );
}
