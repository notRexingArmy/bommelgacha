import { useMemo, useState } from "react";
import { Check, Heart } from "lucide-react";
import { useTranslation } from "react-i18next";
import { CardFace } from "@/components/card/CardFace";
import { useUiStore } from "@/stores/uiStore";
import type {
  CardRecord,
  CatalogSnapshot,
  FinishVariantRecord,
  RarityRecord,
  UserCardRecord,
  WishlistItemRecord,
} from "@/types/domain";
import { TradeCopyPickerModal } from "./TradeCopyPickerModal";
import { computeCardScoreDelta, computeTradeCardValue, formatSignedDelta } from "./tradeUtils";

interface TradePanelGridProps {
  title: string;
  side: "give" | "get";
  partnerName: string;
  catalog: CatalogSnapshot;
  panelCards: UserCardRecord[];
  myCards: UserCardRecord[];
  partnerCards: UserCardRecord[];
  recipientWishlist?: WishlistItemRecord[];
  selectedIds: string[];
  pendingSet: Set<string>;
  onToggle: (userCardId: string) => void;
}

interface StackedTradeCard {
  card: CardRecord;
  rarity: RarityRecord;
  bestFinish: FinishVariantRecord;
  copies: UserCardRecord[];
  pickedCount: number;
  hasTraded: boolean;
  hasPending: boolean;
  matchesWishlist: boolean;
}

export function TradePanelGrid({
  title,
  side,
  partnerName,
  catalog,
  panelCards,
  myCards,
  partnerCards,
  recipientWishlist = [],
  selectedIds,
  pendingSet,
  onToggle,
}: TradePanelGridProps) {
  const { t } = useTranslation();
  const language = useUiStore((s) => s.language);
  const debugSimulateUndiscoveredSecret = useUiStore((s) => s.debugSimulateUndiscoveredSecret);

  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<"rank_asc" | "rank_desc" | "name_asc">("rank_asc");
  const [rarityFilter, setRarityFilter] = useState("all");
  const [variantFilter, setVariantFilter] = useState("all");
  const [dupesOnly, setDupesOnly] = useState(false);
  const [missingOnly, setMissingOnly] = useState(false);
  const [wishlistOnly, setWishlistOnly] = useState(false);
  const [pickerCardId, setPickerCardId] = useState<string | null>(null);

  const cardMap = useMemo(() => new Map(catalog.cards.map((c) => [c.id, c])), [catalog.cards]);
  const rarityMap = useMemo(() => new Map(catalog.rarities.map((r) => [r.id, r])), [catalog.rarities]);
  const finishMap = useMemo(() => new Map(catalog.finishes.map((f) => [f.id, f])), [catalog.finishes]);
  const panelRarityIds = useMemo(() => {
    const ids = new Set<string>();
    for (const uc of panelCards) {
      const card = cardMap.get(uc.card_id);
      if (card) ids.add(card.rarity_id);
    }
    return ids;
  }, [panelCards, cardMap]);
  const visibleRarities = useMemo(
    () =>
      catalog.rarities.filter(
        (r) => !r.is_secret || (!debugSimulateUndiscoveredSecret && panelRarityIds.has(r.id)),
      ),
    [catalog.rarities, debugSimulateUndiscoveredSecret, panelRarityIds],
  );
  const selectedSet = new Set(selectedIds);
  const recipientCards = side === "give" ? partnerCards : myCards;

  const myCountByCard = useMemo(() => {
    const m = new Map<string, number>();
    myCards.forEach((c) => m.set(c.card_id, (m.get(c.card_id) ?? 0) + 1));
    return m;
  }, [myCards]);

  const partnerOwnedSet = useMemo(() => new Set(partnerCards.map((c) => c.card_id)), [partnerCards]);

  const stacks = useMemo<StackedTradeCard[]>(() => {
    const grouped = new Map<string, UserCardRecord[]>();
    for (const uc of panelCards) {
      if (variantFilter !== "all" && uc.finish_id !== variantFilter) continue;
      const arr = grouped.get(uc.card_id) ?? [];
      arr.push(uc);
      grouped.set(uc.card_id, arr);
    }

    const q = search.trim().toLowerCase();
    const list: StackedTradeCard[] = [];

    for (const [cardId, copies] of grouped.entries()) {
      const card = cardMap.get(cardId);
      const rarity = card ? rarityMap.get(card.rarity_id) : undefined;
      if (!card || !rarity) continue;
      if (q && !card.name.toLowerCase().includes(q) && !String(card.rank).includes(q)) continue;
      if (rarityFilter !== "all" && rarity.id !== rarityFilter) continue;
      if (dupesOnly && copies.length < 2) continue;
      if (missingOnly) {
        if (side === "give" && partnerOwnedSet.has(card.id)) continue;
        if (side === "get" && (myCountByCard.get(card.id) ?? 0) > 0) continue;
      }

      const sortedCopies = [...copies].sort((a, b) => {
        if (a.mint_number !== b.mint_number) return a.mint_number - b.mint_number;
        return (finishMap.get(b.finish_id)?.tier_order ?? 0) - (finishMap.get(a.finish_id)?.tier_order ?? 0);
      });
      const highestFinishCopy = [...copies].sort(
        (a, b) => (finishMap.get(b.finish_id)?.tier_order ?? 0) - (finishMap.get(a.finish_id)?.tier_order ?? 0),
      )[0];
      const bestFinish = finishMap.get(highestFinishCopy.finish_id);
      if (!bestFinish) continue;

      const matchesWishlist = recipientWishlist.some(
        (w) =>
          w.card_id === card.id &&
          (w.finish_id === null || sortedCopies.some((c) => c.finish_id === w.finish_id)),
      );
      if (wishlistOnly && !matchesWishlist) continue;

      list.push({
        card,
        rarity,
        bestFinish,
        copies: sortedCopies,
        pickedCount: sortedCopies.filter((c) => selectedSet.has(c.id)).length,
        hasTraded: sortedCopies.some((c) => c.is_traded),
        hasPending: sortedCopies.some((c) => pendingSet.has(c.id)),
        matchesWishlist,
      });
    }

    return list.sort((a, b) => {
      if (a.matchesWishlist !== b.matchesWishlist) return a.matchesWishlist ? -1 : 1;
      if (sortBy === "rank_desc") return b.card.rank - a.card.rank;
      if (sortBy === "name_asc") return a.card.name.localeCompare(b.card.name);
      return a.card.rank - b.card.rank;
    });
  }, [
    panelCards,
    variantFilter,
    search,
    rarityFilter,
    dupesOnly,
    missingOnly,
    wishlistOnly,
    recipientWishlist,
    side,
    partnerOwnedSet,
    myCountByCard,
    cardMap,
    rarityMap,
    finishMap,
    selectedIds,
    pendingSet,
    sortBy,
  ]);

  const activePickerStack = pickerCardId ? stacks.find((s) => s.card.id === pickerCardId) ?? null : null;

  return (
    <div className="flex min-h-0 flex-1 flex-col rounded-2xl border border-white/[0.07] bg-surface-900 p-4">
      <h2 className="mb-3 text-base font-extrabold text-white">{title}</h2>

      <div className="shrink-0 space-y-2.5 text-xs">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t("trading.searchCards")}
          className="w-full rounded-lg border border-white/10 bg-surface-950 px-3 py-2 text-white placeholder:text-slate-500 focus:border-amber-400/60 focus:outline-none"
        />

        <div className="grid grid-cols-3 gap-2">
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as "rank_asc" | "rank_desc" | "name_asc")}
            className="rounded-lg border border-white/10 bg-surface-950 px-2.5 py-2 text-slate-200"
          >
            <option value="rank_asc">{t("collection.sortRankHigh")}</option>
            <option value="rank_desc">{t("collection.sortRankLow")}</option>
            <option value="name_asc">{t("collection.sortNameAsc")}</option>
          </select>

          <select
            value={rarityFilter}
            onChange={(e) => setRarityFilter(e.target.value)}
            className="rounded-lg border border-white/10 bg-surface-950 px-2.5 py-2 text-slate-200"
          >
            <option value="all">{t("trading.allRarities")}</option>
            {visibleRarities.map((r) => (
              <option key={r.id} value={r.id}>
                {language === "de" ? r.name_de : r.name_en}
              </option>
            ))}
          </select>

          <select
            value={variantFilter}
            onChange={(e) => setVariantFilter(e.target.value)}
            className="rounded-lg border border-white/10 bg-surface-950 px-2.5 py-2 text-slate-200"
          >
            <option value="all">{t("trading.allVariants")}</option>
            {catalog.finishes.map((f) => (
              <option key={f.id} value={f.id}>
                {language === "de" ? f.name_de : f.name_en}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-4 py-1 text-slate-300">
          <label className="inline-flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={dupesOnly}
              onChange={() => setDupesOnly((v) => !v)}
              className="h-4 w-4 accent-amber-500"
            />
            <span>{t("trading.duplicatesOnly")}</span>
          </label>
          <label className="inline-flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={missingOnly}
              onChange={() => setMissingOnly((v) => !v)}
              className="h-4 w-4 accent-amber-500"
            />
            <span>
              {side === "give"
                ? t("trading.partnerMissing", { name: partnerName })
                : t("trading.iDontHaveIt")}
            </span>
          </label>
          <label className="inline-flex cursor-pointer items-center gap-2 text-rose-300">
            <input
              type="checkbox"
              checked={wishlistOnly}
              onChange={() => setWishlistOnly((v) => !v)}
              className="h-4 w-4 accent-rose-500"
            />
            <span className="inline-flex items-center gap-1">
              <Heart className="h-3.5 w-3.5 fill-rose-400 text-rose-400" />
              {side === "give"
                ? t("wishlist.partnerWants", { name: partnerName })
                : t("wishlist.onMyWishlist")}
            </span>
          </label>
        </div>
      </div>

      <div className="bommel-scroll mt-2 grid min-h-0 flex-1 auto-rows-max grid-cols-2 gap-4 overflow-y-auto p-3.5 xl:grid-cols-3 2xl:grid-cols-4">
        {stacks.map((stack) => {
          const picked = stack.pickedCount > 0;
          const delta = computeCardScoreDelta(
            stack.card.id,
            stack.bestFinish.id,
            myCards,
            catalog,
            side === "give" ? "lose" : "gain",
          );
          const bestBonus = stack.copies.reduce<"new_card" | "new_variant" | "none">((acc, c) => {
            if (acc === "new_card") return acc;
            const res = computeTradeCardValue(c.card_id, c.finish_id, recipientCards, catalog);
            if (res.bonusType === "new_card") return "new_card";
            if (res.bonusType === "new_variant") return "new_variant";
            return acc;
          }, "none");

          const ownedByMe = myCountByCard.get(stack.card.id) ?? 0;
          const subPill =
            bestBonus === "new_card"
              ? t("trading.newCardBonus")
              : bestBonus === "new_variant"
                ? t("trading.newVariantBonus")
                : side === "get"
                  ? ownedByMe > 0
                    ? t("trading.dupeHave", { count: ownedByMe })
                    : t("trading.newCard")
                  : ownedByMe > 1
                    ? t("trading.spareKeep", { count: ownedByMe - 1 })
                    : t("trading.lastCopy");

          const handleCardClick = () => {
            if (stack.copies.length === 1) {
              onToggle(stack.copies[0].id);
            } else {
              setPickerCardId(stack.card.id);
            }
          };

          return (
            <div key={stack.card.id} className="flex flex-col gap-1.5">
              <div
                className={`relative rounded-[16px] ${
                  picked ? "ring-2 ring-amber-400 ring-offset-2 ring-offset-surface-900" : ""
                }`}
              >
                <CardFace
                  card={stack.card}
                  rarity={stack.rarity}
                  finish={stack.bestFinish}
                  mintNumber={stack.copies[0]?.mint_number}
                  copyCount={stack.copies.length}
                  compact
                  isTraded={stack.copies.length === 1 && stack.hasTraded}
                  inPendingTrade={stack.hasPending}
                  deltaBadge={{
                    text: formatSignedDelta(delta, side),
                    tone: side === "get" ? "positive" : "negative",
                  }}
                  onClick={handleCardClick}
                />
                {stack.matchesWishlist && (
                  <span className="pointer-events-none absolute -left-1.5 -top-1.5 z-30 inline-flex items-center gap-1 rounded-full border border-rose-400/60 bg-rose-600 px-2 py-0.5 text-[10px] font-extrabold text-white shadow-lg">
                    <Heart className="h-2.5 w-2.5 fill-white" />
                    {t("wishlist.wantedTag")}
                  </span>
                )}
                {picked && (
                  <span className="pointer-events-none absolute -right-1.5 -top-1.5 z-30 inline-flex h-6 min-w-6 items-center justify-center gap-0.5 rounded-full bg-amber-400 px-1.5 font-mono text-[11px] font-black text-surface-950 shadow-lg">
                    <Check className="h-3 w-3 stroke-[3]" />
                    {stack.copies.length > 1 && stack.pickedCount}
                  </span>
                )}
              </div>
              <span
                className={`truncate rounded-md border px-2 py-1 text-center text-[10px] font-semibold ${
                  bestBonus !== "none" || (side === "get" && ownedByMe === 0)
                    ? "border-emerald-500/45 bg-emerald-500/15 text-emerald-300"
                    : "border-white/[0.06] bg-surface-950/75 text-slate-400"
                }`}
              >
                {subPill}
              </span>
            </div>
          );
        })}
      </div>

      {activePickerStack && (
        <TradeCopyPickerModal
          card={activePickerStack.card}
          rarity={activePickerStack.rarity}
          copies={activePickerStack.copies}
          side={side}
          catalog={catalog}
          myCards={myCards}
          recipientCards={recipientCards}
          selectedIds={selectedIds}
          pendingSet={pendingSet}
          onToggle={onToggle}
          onClose={() => setPickerCardId(null)}
        />
      )}
    </div>
  );
}