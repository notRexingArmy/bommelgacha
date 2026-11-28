import type { CatalogSnapshot, FinishVariantRecord, TradeDetail, UserCardRecord } from "@/types/domain";

export type TradeBonusType = "new_card" | "new_variant" | "none";

export function shortTradeId(id: string): string {
  return id.replace(/[^a-zA-Z0-9]/g, "").slice(-6).toUpperCase();
}

export function formatScoreCompact(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1000) return `${(value / 1000).toFixed(1)}k`;
  if (abs > 0 && abs < 1) return value.toFixed(1);
  return String(Math.round(value));
}

export function formatSignedDelta(value: number, side: "give" | "get"): string {
  if (side === "get") {
    return `+${formatScoreCompact(Math.abs(value))}`;
  }
  const abs = Math.abs(value);
  return abs === 0 ? "0" : `-${formatScoreCompact(abs)}`;
}

export function formatRelativeAge(iso: string): string {
  const mins = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export function cardFullPointValue(cardId: string, finishId: string, catalog: CatalogSnapshot): number {
  const card = catalog.cards.find((c) => c.id === cardId);
  const rarity = card ? catalog.rarities.find((r) => r.id === card.rarity_id) : undefined;
  const finish = catalog.finishes.find((f) => f.id === finishId);
  if (!card || !rarity || !finish) return 0;
  return (card.custom_point_value ?? rarity.base_point_value) * finish.point_multiplier;
}

export function computeTradeCardValue(
  cardId: string,
  finishId: string,
  recipientCards: UserCardRecord[],
  catalog: CatalogSnapshot,
): { value: number; bonusType: TradeBonusType; multiplier: number } {
  const base = cardFullPointValue(cardId, finishId, catalog);
  if (base <= 0) return { value: 0, bonusType: "none", multiplier: 1 };

  const ownsCard = recipientCards.some((c) => c.card_id === cardId);
  if (!ownsCard) {
    return { value: Math.round(base * 1.5 * 100) / 100, bonusType: "new_card", multiplier: 1.5 };
  }

  const ownsFinish = recipientCards.some((c) => c.card_id === cardId && c.finish_id === finishId);
  if (!ownsFinish) {
    return { value: Math.round(base * 1.25 * 100) / 100, bonusType: "new_variant", multiplier: 1.25 };
  }

  return { value: Math.round(base * 100) / 100, bonusType: "none", multiplier: 1 };
}

export function computeCardScoreDelta(
  cardId: string,
  finishId: string,
  ownedCopies: UserCardRecord[],
  catalog: CatalogSnapshot,
  direction: "lose" | "gain",
): number {
  const card = catalog.cards.find((c) => c.id === cardId);
  const rarity = card ? catalog.rarities.find((r) => r.id === card.rarity_id) : undefined;
  if (!card || !rarity) return 0;
  const finishMap = new Map<string, FinishVariantRecord>(catalog.finishes.map((f) => [f.id, f]));
  const basePts = card.custom_point_value ?? rarity.base_point_value;

  const scoreFor = (copies: Array<{ finish_id: string }>) => {
    const sorted = [...copies].sort(
      (a, b) => (finishMap.get(b.finish_id)?.tier_order ?? 0) - (finishMap.get(a.finish_id)?.tier_order ?? 0),
    );
    return sorted.reduce(
      (acc, c, idx) => acc + (basePts * (finishMap.get(c.finish_id)?.point_multiplier ?? 1)) / (idx + 1),
      0,
    );
  };

  const current = ownedCopies.filter((c) => c.card_id === cardId);
  const before = scoreFor(current);

  if (direction === "gain") {
    const after = scoreFor([...current, { finish_id: finishId }]);
    return Math.round((after - before) * 10) / 10;
  }

  const removeIdx = current.findIndex((c) => c.finish_id === finishId);
  if (removeIdx === -1) return 0;
  const next = [...current];
  next.splice(removeIdx, 1);
  const after = scoreFor(next);
  return Math.round((after - before) * 10) / 10;
}

export function tradeStatusMeta(status: TradeDetail["status"]): { label: string; badgeClass: string } {
  if (status === "accepted") return { label: "ACCEPTED", badgeClass: "border-emerald-500/55 bg-emerald-500/10 text-emerald-300" };
  if (status === "declined") return { label: "DENIED", badgeClass: "border-rose-500/55 bg-rose-500/10 text-rose-300" };
  if (status === "pending") return { label: "PENDING", badgeClass: "border-amber-400/55 bg-amber-500/10 text-amber-200" };
  if (status === "reverted") return { label: "REVERTED", badgeClass: "border-amber-500/55 bg-amber-500/10 text-amber-300" };
  return { label: "INVALID", badgeClass: "border-slate-500/45 bg-slate-500/10 text-slate-300" };
}