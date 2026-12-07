import type { RarityRecord } from "@/types/domain";

export interface TierBannerTheme {
  headerBg: string;
  pillBg: string;
  pillBorder: string;
  pillText: string;
  accentHex: string;
}

export function getRarityTierTheme(rarity?: RarityRecord | null): TierBannerTheme {
  if (!rarity) {
    return {
      headerBg: "linear-gradient(90deg, #94a3b8 0%, #64748b 55%, #475569 100%)",
      pillBg: "rgba(100, 116, 139, 0.35)",
      pillBorder: "rgba(148, 163, 184, 0.55)",
      pillText: "#f1f5f9",
      accentHex: "#94a3b8",
    };
  }

  const slug = rarity.slug.toLowerCase();
  if (slug === "common") {
    return {
      headerBg: "linear-gradient(90deg, #e2e8f0 0%, #cbd5e1 45%, #94a3b8 100%)",
      pillBg: "rgba(148, 163, 184, 0.32)",
      pillBorder: "rgba(226, 232, 240, 0.55)",
      pillText: "#ffffff",
      accentHex: "#cbd5e1",
    };
  }
  if (slug === "uncommon") {
    return {
      headerBg: "linear-gradient(90deg, #34d399 0%, #10b981 55%, #059669 100%)",
      pillBg: "rgba(16, 185, 129, 0.28)",
      pillBorder: "rgba(52, 211, 153, 0.6)",
      pillText: "#d1fae5",
      accentHex: "#34d399",
    };
  }
  if (slug === "rare") {
    return {
      headerBg: "linear-gradient(90deg, #38bdf8 0%, #3b82f6 55%, #6366f1 100%)",
      pillBg: "rgba(59, 130, 246, 0.28)",
      pillBorder: "rgba(96, 165, 250, 0.6)",
      pillText: "#dbeafe",
      accentHex: "#60a5fa",
    };
  }
  if (slug === "epic") {
    return {
      headerBg: "linear-gradient(90deg, #c084fc 0%, #9333ea 55%, #6d28d9 100%)",
      pillBg: "rgba(147, 51, 234, 0.3)",
      pillBorder: "rgba(192, 132, 252, 0.6)",
      pillText: "#f3e8ff",
      accentHex: "#c084fc",
    };
  }
  if (slug === "thumbnails" || slug === "cinema") {
    return {
      headerBg: "linear-gradient(90deg, #fb7185 0%, #e11d48 55%, #9f1239 100%)",
      pillBg: "rgba(225, 29, 72, 0.3)",
      pillBorder: "rgba(251, 113, 133, 0.6)",
      pillText: "#ffe4e6",
      accentHex: "#fb7185",
    };
  }
  if (slug === "legendary") {
    return {
      headerBg: "linear-gradient(90deg, #fde047 0%, #f59e0b 55%, #ea580c 100%)",
      pillBg: "rgba(245, 158, 11, 0.3)",
      pillBorder: "rgba(253, 224, 71, 0.65)",
      pillText: "#fef08a",
      accentHex: "#fbbf24",
    };
  }
  if (slug === "mythical") {
    return {
      headerBg: "linear-gradient(90deg, #fb7185 0%, #f43f5e 45%, #a855f7 100%)",
      pillBg: "rgba(244, 63, 94, 0.32)",
      pillBorder: "rgba(251, 113, 133, 0.65)",
      pillText: "#fecdd3",
      accentHex: "#f43f5e",
    };
  }
  if (slug === "special_edition") {
    return {
      headerBg: "linear-gradient(90deg, #22d3ee 0%, #0ea5e9 55%, #6366f1 100%)",
      pillBg: "rgba(14, 165, 233, 0.3)",
      pillBorder: "rgba(34, 211, 238, 0.65)",
      pillText: "#cffafe",
      accentHex: "#22d3ee",
    };
  }
  if (slug === "divine") {
    return {
      headerBg: "linear-gradient(90deg, #f472b6 0%, #facc15 35%, #34d399 70%, #60a5fa 100%)",
      pillBg: "rgba(236, 72, 153, 0.28)",
      pillBorder: "rgba(250, 204, 21, 0.65)",
      pillText: "#fef9c3",
      accentHex: "#f472b6",
    };
  }
  if (rarity.is_secret || slug === "secret") {
    return {
      headerBg: "linear-gradient(90deg, #a855f7 0%, #4c1d95 55%, #1e1b4b 100%)",
      pillBg: "rgba(139, 92, 246, 0.35)",
      pillBorder: "rgba(192, 132, 252, 0.7)",
      pillText: "#e9d5ff",
      accentHex: "#a855f7",
    };
  }

  return {
    headerBg: "linear-gradient(90deg, #94a3b8 0%, #64748b 60%, #475569 100%)",
    pillBg: "rgba(100, 116, 139, 0.32)",
    pillBorder: "rgba(148, 163, 184, 0.55)",
    pillText: "#f1f5f9",
    accentHex: "#94a3b8",
  };
}
