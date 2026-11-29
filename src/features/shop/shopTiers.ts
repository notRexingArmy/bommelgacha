export type ShopTierId = "standard" | "rare" | "epic" | "mythical";

export interface ShopTierStyle {
  id: ShopTierId;
  cardBg: string;
  cardBorder: string;
  dotColor: string;
  badgeBg: string;
  badgeText: string;
  chipBorder: string;
  chipActiveBg: string;
  glow: string;
}

export const SHOP_TIERS: Record<ShopTierId, ShopTierStyle> = {
  standard: {
    id: "standard",
    cardBg: "linear-gradient(180deg, rgba(30,41,59,0.92) 0%, rgba(17,24,39,0.96) 100%)",
    cardBorder: "rgba(148,163,184,0.3)",
    dotColor: "#94a3b8",
    badgeBg: "rgba(148,163,184,0.16)",
    badgeText: "#cbd5e1",
    chipBorder: "rgba(148,163,184,0.4)",
    chipActiveBg: "rgba(148,163,184,0.2)",
    glow: "0 10px 26px rgba(0,0,0,0.45)",
  },
  rare: {
    id: "rare",
    cardBg: "linear-gradient(180deg, rgba(14,56,96,0.9) 0%, rgba(15,27,48,0.96) 100%)",
    cardBorder: "rgba(56,189,248,0.48)",
    dotColor: "#38bdf8",
    badgeBg: "rgba(56,189,248,0.18)",
    badgeText: "#7dd3fc",
    chipBorder: "rgba(56,189,248,0.5)",
    chipActiveBg: "rgba(56,189,248,0.22)",
    glow: "0 10px 28px rgba(14,165,233,0.2)",
  },
  epic: {
    id: "epic",
    cardBg: "linear-gradient(180deg, rgba(76,29,122,0.9) 0%, rgba(28,16,48,0.96) 100%)",
    cardBorder: "rgba(192,132,252,0.55)",
    dotColor: "#c084fc",
    badgeBg: "rgba(192,132,252,0.18)",
    badgeText: "#e9d5ff",
    chipBorder: "rgba(192,132,252,0.55)",
    chipActiveBg: "rgba(192,132,252,0.22)",
    glow: "0 10px 30px rgba(168,85,247,0.26)",
  },
  mythical: {
    id: "mythical",
    cardBg: "linear-gradient(180deg, rgba(102,52,18,0.92) 0%, rgba(36,20,12,0.97) 100%)",
    cardBorder: "rgba(251,191,36,0.62)",
    dotColor: "#fbbf24",
    badgeBg: "rgba(251,191,36,0.2)",
    badgeText: "#fde68a",
    chipBorder: "rgba(251,191,36,0.6)",
    chipActiveBg: "rgba(251,191,36,0.24)",
    glow: "0 12px 32px rgba(245,158,11,0.3)",
  },
};

export const SHOP_TIER_LIST: ShopTierId[] = ["standard", "rare", "epic", "mythical"];

export function getShopItemTier(coinPrice: number): ShopTierStyle {
  if (coinPrice >= 750) return SHOP_TIERS.mythical;
  if (coinPrice >= 500) return SHOP_TIERS.epic;
  if (coinPrice >= 300) return SHOP_TIERS.rare;
  return SHOP_TIERS.standard;
}
