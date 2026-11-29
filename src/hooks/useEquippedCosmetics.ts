import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { shopService } from "@/services/shopService";
import type { SoundThemeId } from "@/services/soundService";
import type { ShopItemRecord, UserCosmeticRecord } from "@/types/domain";

export interface EquippedCosmetics {
  packWrapper?: {
    gradient: string;
    border: string;
    accent: string;
    label: string;
  };
  cardBack?: {
    gradient: string;
    border: string;
    accent: string;
    emblem: string;
  };
  profileFrame?: {
    ringClass: string;
  };
  nameStyle?: {
    className: string;
  };
  title?: {
    title_de: string;
    title_en: string;
    color: string;
  };
  soundPack?: {
    soundTheme: SoundThemeId;
  };
}

export function resolveEquippedCosmetics(
  shopItems: ShopItemRecord[],
  userCosmetics: UserCosmeticRecord[],
): EquippedCosmetics {
  const itemMap = new Map(shopItems.map((i) => [i.id, i]));
  const result: EquippedCosmetics = {};

  for (const uc of userCosmetics) {
    if (!uc.is_equipped) continue;
    const item = itemMap.get(uc.shop_item_id);
    if (!item) continue;
    const cfg = (item.asset_config ?? {}) as Record<string, string | undefined>;
    if (item.category === "pack_wrapper") {
      result.packWrapper = {
        gradient: cfg.gradient ?? "linear-gradient(180deg, #3b373b 0%, #262328 55%, #1a181c 100%)",
        border: cfg.border ?? "rgba(255,255,255,0.18)",
        accent: cfg.accent ?? "#fbbf24",
        label: cfg.label ?? "CLASSIC SERIES",
      };
    } else if (item.category === "card_back") {
      result.cardBack = {
        gradient: cfg.gradient ?? "linear-gradient(135deg, #232530 0%, #15171f 50%, #0b0c11 100%)",
        border: cfg.border ?? "rgba(251,191,36,0.45)",
        accent: cfg.accent ?? "#fcd34d",
        emblem: cfg.emblem ?? "✦",
      };
    } else if (item.category === "profile_frame" && cfg.ringClass) {
      result.profileFrame = { ringClass: cfg.ringClass };
    } else if (item.category === "name_style" && cfg.className) {
      result.nameStyle = { className: cfg.className };
    } else if (item.category === "title") {
      result.title = {
        title_de: cfg.title_de ?? item.name_de,
        title_en: cfg.title_en ?? item.name_en,
        color: cfg.color ?? "#fbbf24",
      };
    } else if (item.category === "sound_pack" && cfg.soundTheme) {
      result.soundPack = { soundTheme: cfg.soundTheme as SoundThemeId };
    }
  }

  return result;
}

export function useEquippedCosmetics(userId: string | undefined) {
  const shopQuery = useQuery({
    queryKey: ["shop-items"],
    queryFn: () => shopService.fetchShopCosmetics(),
    staleTime: 1000 * 60 * 5,
    enabled: Boolean(userId),
  });

  const userCosmeticsQuery = useQuery({
    queryKey: ["user-cosmetics", userId],
    queryFn: () => shopService.fetchUserCosmetics(userId!),
    staleTime: 1000 * 60,
    enabled: Boolean(userId),
  });

  const equipped = useMemo(
    () => resolveEquippedCosmetics(shopQuery.data ?? [], userCosmeticsQuery.data ?? []),
    [shopQuery.data, userCosmeticsQuery.data],
  );

  return {
    equipped,
    shopItems: shopQuery.data ?? [],
    userCosmetics: userCosmeticsQuery.data ?? [],
    isLoading: shopQuery.isLoading || userCosmeticsQuery.isLoading,
  };
}
