import type {
  AppLanguage,
  CardRecord,
  CatalogSnapshot,
  FinishVariantRecord,
  RarityRecord,
  UserCardRecord,
} from "@/types/domain";
import { formatCopyBadge } from "./copyBadgeUtils";

export type ShowMode = "owned" | "undiscovered" | "all";

export type CollectionSort =
  | "rank_asc"
  | "rank_desc"
  | "name_asc"
  | "recent"
  | "oldest"
  | "duplicates"
  | `finish:${string}`;

export interface StackedCollectionCard {
  card: CardRecord;
  rarity: RarityRecord;
  copies: UserCardRecord[];
  bestFinish: FinishVariantRecord;
  isOwned: boolean;
  hasFavorite: boolean;
  hasPendingTrade: boolean;
  newestObtainedAt: string;
  oldestObtainedAt: string;
  copyBadgeText?: string;
}

export interface CardDropBreakdown {
  isFixedOverride: boolean;
  rarityTierProb: number;
  withinRarityProb: number;
  poolSize: number;
  cardProb: number;
}

export function computeCardDropBreakdown(card: CardRecord, catalog: CatalogSnapshot): CardDropBreakdown {
  const activeCards = catalog.cards.filter((c) => c.status === "active");
  const activeRarityIds = new Set(catalog.rarities.filter((r) => r.is_active).map((r) => r.id));

  const fixedTotal = activeCards.reduce(
    (sum, c) =>
      activeRarityIds.has(c.rarity_id) && c.custom_drop_rate !== null && c.custom_drop_rate > 0
        ? sum + c.custom_drop_rate
        : sum,
    0,
  );
  const fixedDenom = Math.max(100, fixedTotal);

  if (card.custom_drop_rate !== null && card.custom_drop_rate !== undefined) {
    if (card.custom_drop_rate <= 0 || !activeRarityIds.has(card.rarity_id)) {
      return { isFixedOverride: true, rarityTierProb: 0, withinRarityProb: 0, poolSize: 1, cardProb: 0 };
    }
    const prob = card.custom_drop_rate / fixedDenom;
    return { isFixedOverride: true, rarityTierProb: prob, withinRarityProb: 1, poolSize: 1, cardProb: prob };
  }

  const cardWeight = card.custom_drop_weight ?? 1;
  if (cardWeight <= 0) {
    return { isFixedOverride: false, rarityTierProb: 0, withinRarityProb: 0, poolSize: 0, cardProb: 0 };
  }

  const normalCards = activeCards.filter(
    (c) => (c.custom_drop_rate === null || c.custom_drop_rate === undefined) && (c.custom_drop_weight ?? 1) > 0,
  );
  const eligibleRarities = catalog.rarities.filter(
    (r) => r.is_active && r.drop_rate > 0 && normalCards.some((c) => c.rarity_id === r.id),
  );
  const totalRarityWeight = eligibleRarities.reduce((sum, r) => sum + r.drop_rate, 0);
  const rarity = eligibleRarities.find((r) => r.id === card.rarity_id);
  if (!rarity || totalRarityWeight <= 0) {
    return { isFixedOverride: false, rarityTierProb: 0, withinRarityProb: 0, poolSize: 0, cardProb: 0 };
  }

  const remainingPoolProb = Math.max(0, 1 - fixedTotal / fixedDenom);
  const rarityTierProb = remainingPoolProb * (rarity.drop_rate / totalRarityWeight);
  const pool = normalCards.filter((c) => c.rarity_id === rarity.id);
  const totalWeight = pool.reduce((sum, c) => sum + (c.custom_drop_weight ?? 1), 0);
  if (totalWeight <= 0) {
    return { isFixedOverride: false, rarityTierProb, withinRarityProb: 0, poolSize: pool.length, cardProb: 0 };
  }
  const withinRarityProb = cardWeight / totalWeight;
  return {
    isFixedOverride: false,
    rarityTierProb,
    withinRarityProb,
    poolSize: pool.length,
    cardProb: rarityTierProb * withinRarityProb,
  };
}

export function computeCardDropProbability(card: CardRecord, catalog: CatalogSnapshot): number {
  return computeCardDropBreakdown(card, catalog).cardProb;
}

export function computeFinishProbabilities(finishes: FinishVariantRecord[]): Map<string, number> {
  const sorted = [...finishes].sort((a, b) => a.tier_order - b.tier_order);
  const result = new Map<string, number>();
  let reachProb = 1;

  for (let i = 0; i < sorted.length; i += 1) {
    const f = sorted[i];
    if (i > 0) reachProb *= f.upgrade_chance;
    const nextUpgrade = i + 1 < sorted.length ? sorted[i + 1].upgrade_chance : 0;
    result.set(f.id, reachProb * (1 - nextUpgrade));
  }
  return result;
}

export function computeDiminishingPoints(
  card: CardRecord,
  rarity: RarityRecord,
  copies: UserCardRecord[],
  finishMap: Map<string, FinishVariantRecord>,
): number {
  if (copies.length === 0) return 0;
  const basePts = card.custom_point_value ?? rarity.base_point_value;
  const sorted = [...copies].sort(
    (a, b) => (finishMap.get(b.finish_id)?.tier_order ?? 0) - (finishMap.get(a.finish_id)?.tier_order ?? 0),
  );
  let total = 0;
  sorted.forEach((uc, idx) => {
    const mult = finishMap.get(uc.finish_id)?.point_multiplier ?? 1;
    total += (basePts * mult) / (idx + 1);
  });
  return Math.round(total * 100) / 100;
}

export function computeDismantleCoins(
  card: CardRecord,
  rarity: RarityRecord,
  finish: FinishVariantRecord,
): number {
  const baseCoins = card.custom_dismantle_coins ?? rarity.base_dismantle_coins;
  return Math.floor(baseCoins * finish.dismantle_multiplier);
}

export function previewBulkDismantle(
  userCards: UserCardRecord[],
  catalog: CatalogSnapshot,
  rarityIds: string[],
  keepCount: number,
  excludeFavorites: boolean,
  excludeSpecialFinishes: boolean,
): { count: number; totalCoins: number } {
  const cardMap = new Map(catalog.cards.map((c) => [c.id, c]));
  const rarityMap = new Map(catalog.rarities.map((r) => [r.id, r]));
  const finishMap = new Map(catalog.finishes.map((f) => [f.id, f]));

  const grouped = new Map<string, UserCardRecord[]>();
  for (const uc of userCards) {
    const list = grouped.get(uc.card_id) ?? [];
    list.push(uc);
    grouped.set(uc.card_id, list);
  }

  let count = 0;
  let totalCoins = 0;

  for (const copies of grouped.values()) {
    const sorted = [...copies].sort((a, b) => {
      if (Boolean(a.is_locked) !== Boolean(b.is_locked)) return a.is_locked ? -1 : 1;
      if (a.is_favorite !== b.is_favorite) return a.is_favorite ? -1 : 1;
      if (a.is_traded !== b.is_traded) return a.is_traded ? -1 : 1;
      const tierDiff = (finishMap.get(b.finish_id)?.tier_order ?? 0) - (finishMap.get(a.finish_id)?.tier_order ?? 0);
      if (tierDiff !== 0) return tierDiff;
      return a.mint_number - b.mint_number;
    });

    for (const uc of sorted.slice(keepCount)) {
      const card = cardMap.get(uc.card_id);
      const rarity = card ? rarityMap.get(card.rarity_id) : undefined;
      const finish = finishMap.get(uc.finish_id);
      if (!card || !rarity || !finish) continue;
      if (!rarityIds.includes(rarity.id) || uc.is_traded || uc.is_locked) continue;
      if (excludeFavorites && uc.is_favorite) continue;
      if (excludeSpecialFinishes && finish.tier_order > 0) continue;
      count += 1;
      totalCoins += computeDismantleCoins(card, rarity, finish);
    }
  }

  return { count, totalCoins };
}

export function buildCollectionItems(
  catalog: CatalogSnapshot,
  userCards: UserCardRecord[],
  pendingTradeSet: Set<string>,
  showMode: ShowMode,
  variantFilter: string,
  language: AppLanguage,
  canSeeSecret = true,
): StackedCollectionCard[] {
  const rarityMap = new Map(catalog.rarities.map((r) => [r.id, r]));
  const finishMap = new Map(catalog.finishes.map((f) => [f.id, f]));
  const sortedFinishes = [...catalog.finishes].sort((a, b) => a.tier_order - b.tier_order);
  const baseFinish = sortedFinishes[0];
  const requestedFinish = variantFilter !== "all" ? finishMap.get(variantFilter) : undefined;

  const copiesByCard = new Map<string, UserCardRecord[]>();
  for (const uc of userCards) {
    const list = copiesByCard.get(uc.card_id) ?? [];
    list.push(uc);
    copiesByCard.set(uc.card_id, list);
  }

  const items: StackedCollectionCard[] = [];

  for (const card of catalog.cards) {
    if (card.status !== "active") continue;
    const rarity = rarityMap.get(card.rarity_id);
    if (!rarity || !baseFinish) continue;

    const allCopies = copiesByCard.get(card.id) ?? [];
    const scopedCopies = requestedFinish
      ? allCopies.filter((c) => c.finish_id === requestedFinish.id)
      : allCopies;

    const isOwned = scopedCopies.length > 0;
    if (!canSeeSecret && rarity.is_secret && allCopies.length === 0) continue;
    if (!isOwned && allCopies.length === 0 && card.is_hidden) continue;
    if (showMode === "owned" && !isOwned) continue;
    if (showMode === "undiscovered" && isOwned) continue;

    const sortedCopies = [...scopedCopies].sort((a, b) => {
      if (a.mint_number !== b.mint_number) return a.mint_number - b.mint_number;
      return (finishMap.get(b.finish_id)?.tier_order ?? 0) - (finishMap.get(a.finish_id)?.tier_order ?? 0);
    });

    const highestFinishCopy = [...scopedCopies].sort(
      (a, b) => (finishMap.get(b.finish_id)?.tier_order ?? 0) - (finishMap.get(a.finish_id)?.tier_order ?? 0),
    )[0];

    const bestFinish =
      requestedFinish ?? finishMap.get(highestFinishCopy?.finish_id ?? "") ?? baseFinish;
    const dates = sortedCopies.map((c) => c.obtained_at).sort();

    items.push({
      card,
      rarity,
      copies: sortedCopies,
      bestFinish,
      isOwned,
      hasFavorite: sortedCopies.some((c) => c.is_favorite),
      hasPendingTrade: sortedCopies.some((c) => pendingTradeSet.has(c.id)),
      newestObtainedAt: dates[dates.length - 1] ?? "",
      oldestObtainedAt: dates[0] ?? "",
      copyBadgeText: formatCopyBadge(sortedCopies, catalog.finishes, language),
    });
  }

  return items;
}

export function sortCollectionItems(
  items: StackedCollectionCard[],
  sortBy: CollectionSort,
): StackedCollectionCard[] {
  return [...items].sort((a, b) => {
    if (sortBy.startsWith("finish:")) {
      const targetFinishId = sortBy.slice("finish:".length);
      const aHas = a.copies.some((c) => c.finish_id === targetFinishId) ? 1 : 0;
      const bHas = b.copies.some((c) => c.finish_id === targetFinishId) ? 1 : 0;
      if (aHas !== bHas) return bHas - aHas;
      return a.card.rank - b.card.rank;
    }

    switch (sortBy) {
      case "rank_desc":
        return b.card.rank - a.card.rank;
      case "name_asc":
        return a.card.name.localeCompare(b.card.name);
      case "recent":
        return b.newestObtainedAt.localeCompare(a.newestObtainedAt) || a.card.rank - b.card.rank;
      case "oldest":
        return (a.oldestObtainedAt || "9").localeCompare(b.oldestObtainedAt || "9") || a.card.rank - b.card.rank;
      case "duplicates":
        return b.copies.length - a.copies.length || a.card.rank - b.card.rank;
      case "rank_asc":
      default:
        return a.card.rank - b.card.rank;
    }
  });
}