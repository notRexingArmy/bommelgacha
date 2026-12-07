import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeftRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Coins,
  Eye,
  Heart,
  Lock,
  RefreshCw,
  Search,
  Sparkles,
  Target,
  X,
} from "lucide-react";
import { getMintBadgeClass } from "@/components/card/mintUtils";
import { SetLossWarningBox, getBrokenSetsIfRemoved, useActiveCardSets } from "@/features/sets/cardSetLossUtils";
import { useCardImage } from "@/hooks/useCardImage";
import { useInView } from "@/hooks/useInView";
import { useUiStore } from "@/stores/uiStore";
import type { CardRecord, CatalogSnapshot, FinishVariantRecord, ProfileRecord, RarityRecord, UserCardRecord } from "@/types/domain";

const WANTED_PAGE_SIZE = 24;
const OFFER_PAGE_SIZE = 24;

type OfferSortMode = "newest" | "rarity" | "rank" | "mint";

function BountyCardThumb({ card }: { card: CardRecord }) {
  const { ref, hasEnteredView } = useInView<HTMLDivElement>("140px");
  const { src } = useCardImage(card, "thumb", hasEnteredView);
  return (
    <div ref={ref} className="h-9 w-16 shrink-0 overflow-hidden rounded-md bg-surface-900 ring-1 ring-white/10">
      {src && <img src={src} alt={card.name} decoding="async" className="h-full w-full object-cover" />}
    </div>
  );
}

export interface SubmitBountyPayload {
  wantedCardId: string;
  wantedFinishId: string | null;
  rewardCoins: number;
  offeredUserCardIds: string[];
  note: string | null;
}

export function CreateBountyModal({
  open,
  profile,
  catalog,
  myCopies,
  pendingTradeSet,
  escrowedIds,
  isSyncingInventory,
  isSubmitting,
  onRefreshInventory,
  onClose,
  onSubmit,
}: {
  open: boolean;
  profile: ProfileRecord;
  catalog: CatalogSnapshot;
  myCopies: UserCardRecord[];
  pendingTradeSet: Set<string>;
  escrowedIds: Set<string>;
  isSyncingInventory: boolean;
  isSubmitting: boolean;
  onRefreshInventory: () => void;
  onClose: () => void;
  onSubmit: (payload: SubmitBountyPayload) => void;
}) {
  const language = useUiStore((s) => s.language);
  const isDe = language === "de";
  const backdropDownRef = useRef(false);

  const [wantedCardId, setWantedCardId] = useState("");
  const [wantedFinishId, setWantedFinishId] = useState("");
  const [wantedSearch, setWantedSearch] = useState("");
  const [wantedRarityFilter, setWantedRarityFilter] = useState("");
  const [wantedUnownedOnly, setWantedUnownedOnly] = useState(false);
  const [wantedPage, setWantedPage] = useState(0);

  const [rewardCoins, setRewardCoins] = useState(100);
  const [offeredIds, setOfferedIds] = useState<string[]>([]);
  const [offerSearch, setOfferSearch] = useState("");
  const [offerRarityFilter, setOfferRarityFilter] = useState("");
  const [offerFinishFilter, setOfferFinishFilter] = useState("");
  const [offerDupesOnly, setOfferDupesOnly] = useState(false);
  const [offerSort, setOfferSort] = useState<OfferSortMode>("newest");
  const [showUnavailable, setShowUnavailable] = useState(false);
  const [offerPage, setOfferPage] = useState(0);
  const [note, setNote] = useState("");

  useEffect(() => {
    if (!open) return;
    onRefreshInventory();
  }, [open, onRefreshInventory]);

  const cardMap = useMemo(() => new Map(catalog.cards.map((c) => [c.id, c])), [catalog.cards]);
  const rarityMap = useMemo(() => new Map(catalog.rarities.map((r) => [r.id, r])), [catalog.rarities]);
  const finishMap = useMemo(() => new Map(catalog.finishes.map((f) => [f.id, f])), [catalog.finishes]);

  const copyCountsByCardId = useMemo(() => {
    const map = new Map<string, number>();
    for (const uc of myCopies) {
      map.set(uc.card_id, (map.get(uc.card_id) ?? 0) + 1);
    }
    return map;
  }, [myCopies]);

  const unavailableReasonMap = useMemo(() => {
    const reasons = new Map<string, "favorite" | "locked" | "in_trade" | "in_bounty">();
    for (const uc of myCopies) {
      if (uc.is_favorite) reasons.set(uc.id, "favorite");
      else if (uc.is_locked) reasons.set(uc.id, "locked");
      else if (pendingTradeSet.has(uc.id)) reasons.set(uc.id, "in_trade");
      else if (escrowedIds.has(uc.id)) reasons.set(uc.id, "in_bounty");
    }
    return reasons;
  }, [myCopies, pendingTradeSet, escrowedIds]);

  useEffect(() => {
    if (!open) return;
    setOfferedIds((prev) =>
      prev.filter((id) => myCopies.some((uc) => uc.id === id) && !unavailableReasonMap.has(id)),
    );
  }, [open, myCopies, unavailableReasonMap]);

  useEffect(() => {
    setWantedPage(0);
  }, [wantedSearch, wantedRarityFilter, wantedUnownedOnly]);

  useEffect(() => {
    setOfferPage(0);
  }, [offerSearch, offerRarityFilter, offerFinishFilter, offerDupesOnly, offerSort, showUnavailable]);

  const wantedFiltered = useMemo(() => {
    const q = wantedSearch.trim().toLowerCase();
    return catalog.cards.filter((c) => {
      if (c.is_hidden || c.status !== "active") return false;
      if (wantedRarityFilter && c.rarity_id !== wantedRarityFilter) return false;
      if (wantedUnownedOnly && (copyCountsByCardId.get(c.id) ?? 0) > 0) return false;
      if (q && !c.name.toLowerCase().includes(q) && !String(c.rank).includes(q)) return false;
      return true;
    });
  }, [catalog.cards, wantedRarityFilter, wantedUnownedOnly, wantedSearch, copyCountsByCardId]);

  const wantedTotalPages = Math.max(1, Math.ceil(wantedFiltered.length / WANTED_PAGE_SIZE));
  const safeWantedPage = Math.min(wantedPage, wantedTotalPages - 1);
  const pagedWantedCards = wantedFiltered.slice(
    safeWantedPage * WANTED_PAGE_SIZE,
    (safeWantedPage + 1) * WANTED_PAGE_SIZE,
  );

  const offerMatchingAll = useMemo(() => {
    const q = offerSearch.trim().toLowerCase();
    const list = myCopies.filter((uc) => {
      const card = cardMap.get(uc.card_id);
      if (!card) return false;
      if (offerRarityFilter && card.rarity_id !== offerRarityFilter) return false;
      if (offerFinishFilter && uc.finish_id !== offerFinishFilter) return false;
      if (offerDupesOnly && (copyCountsByCardId.get(uc.card_id) ?? 0) < 2) return false;
      if (q && !card.name.toLowerCase().includes(q) && !String(card.rank).includes(q)) return false;
      return true;
    });

    list.sort((a, b) => {
      if (offerSort === "newest") {
        const diff = new Date(b.obtained_at).getTime() - new Date(a.obtained_at).getTime();
        if (diff !== 0) return diff;
      } else if (offerSort === "rarity") {
        const ra = rarityMap.get(cardMap.get(a.card_id)?.rarity_id ?? "")?.sort_order ?? 99;
        const rb = rarityMap.get(cardMap.get(b.card_id)?.rarity_id ?? "")?.sort_order ?? 99;
        if (ra !== rb) return ra - rb;
      } else if (offerSort === "rank") {
        const ka = cardMap.get(a.card_id)?.rank ?? 999999;
        const kb = cardMap.get(b.card_id)?.rank ?? 999999;
        if (ka !== kb) return ka - kb;
      } else if (offerSort === "mint") {
        if (a.mint_number !== b.mint_number) return a.mint_number - b.mint_number;
      }
      return a.mint_number - b.mint_number;
    });

    return list;
  }, [
    myCopies,
    cardMap,
    rarityMap,
    offerRarityFilter,
    offerFinishFilter,
    offerDupesOnly,
    offerSearch,
    offerSort,
    copyCountsByCardId,
  ]);

  const unavailableCount = useMemo(
    () => offerMatchingAll.filter((uc) => unavailableReasonMap.has(uc.id)).length,
    [offerMatchingAll, unavailableReasonMap],
  );

  const visibleOfferCopies = useMemo(() => {
    if (showUnavailable) return offerMatchingAll;
    return offerMatchingAll.filter((uc) => !unavailableReasonMap.has(uc.id));
  }, [offerMatchingAll, showUnavailable, unavailableReasonMap]);

  const offerTotalPages = Math.max(1, Math.ceil(visibleOfferCopies.length / OFFER_PAGE_SIZE));
  const safeOfferPage = Math.min(offerPage, offerTotalPages - 1);
  const pagedOfferCopies = visibleOfferCopies.slice(
    safeOfferPage * OFFER_PAGE_SIZE,
    (safeOfferPage + 1) * OFFER_PAGE_SIZE,
  );

  const activeSetsQuery = useActiveCardSets(open);
  const brokenSets = useMemo(
    () => getBrokenSetsIfRemoved(offeredIds, myCopies, activeSetsQuery.data ?? []),
    [offeredIds, myCopies, activeSetsQuery.data],
  );

  if (!open) return null;

  const isUnlimitedCoins = Boolean(
    profile.role === "admin" && profile.debug_mode_active && profile.debug_unlimited_coins,
  );
  const maxCoins = isUnlimitedCoins ? undefined : profile.bommel_coins;
  const effectiveCoins = Math.max(
    0,
    isUnlimitedCoins ? Math.floor(rewardCoins || 0) : Math.min(profile.bommel_coins, Math.floor(rewardCoins || 0)),
  );
  const selectedWantedCard = wantedCardId ? cardMap.get(wantedCardId) : undefined;
  const selectedWantedRarity: RarityRecord | undefined = selectedWantedCard
    ? rarityMap.get(selectedWantedCard.rarity_id)
    : undefined;
  const selectedWantedFinish: FinishVariantRecord | undefined = wantedFinishId
    ? finishMap.get(wantedFinishId)
    : undefined;
  const canPost = Boolean(wantedCardId && (effectiveCoins > 0 || offeredIds.length > 0) && !isSubmitting);

  const toggleOfferedId = (id: string) => {
    if (unavailableReasonMap.has(id)) return;
    setOfferedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 5 ? [...prev, id] : prev,
    );
  };

  const reasonLabel = (reason: "favorite" | "locked" | "in_trade" | "in_bounty") => {
    if (reason === "favorite") return isDe ? "Favorit" : "Favorite";
    if (reason === "locked") return isDe ? "Gesperrt" : "Locked";
    if (reason === "in_trade") return isDe ? "Im Tausch" : "In Trade";
    return isDe ? "Im Kopfgeld" : "In Bounty";
  };

  return createPortal(
    <div
      onPointerDown={(e) => {
        backdropDownRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (backdropDownRef.current && e.target === e.currentTarget) onClose();
        backdropDownRef.current = false;
      }}
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/80 p-2 backdrop-blur-sm sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-amber-400/30 bg-[#12131a] text-xs shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-400/35 bg-amber-500/15 text-amber-300">
              <Target className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-base font-black text-white sm:text-lg">
                {isDe ? "Neues Kopfgeld ausschreiben" : "Post a New Bounty"}
              </h2>
              <p className="text-[11px] text-slate-400">
                {isDe
                  ? "Coins & Karten werden sicher hinterlegt und bei Abbruch/Ablauf (7 Tage) zurückerstattet."
                  : "Coins & cards are safely escrowed and auto-refunded if cancelled or expired after 7 days."}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRefreshInventory}
              disabled={isSyncingInventory}
              title={isDe ? "Inventar aktualisieren" : "Refresh inventory"}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-surface-800 px-2.5 py-1.5 text-[11px] font-bold text-slate-200 hover:bg-surface-700 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isSyncingInventory ? "animate-spin text-amber-300" : ""}`} />
              <span className="hidden sm:inline">{isDe ? "Aktualisieren" : "Refresh"}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-surface-800 text-slate-300 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="bommel-scroll flex-1 overflow-y-auto p-4 sm:p-5">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="space-y-3 rounded-2xl border border-white/[0.08] bg-surface-900/60 p-3.5 lg:col-span-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black uppercase tracking-wider text-amber-300">
                  {isDe ? "1. Gesuchte Karte" : "1. Wanted Card"}
                </span>
                <span className="font-mono text-[11px] text-slate-400">
                  {wantedFiltered.length} {isDe ? "Treffer" : "matches"}
                </span>
              </div>

              {selectedWantedCard ? (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-400/50 bg-amber-500/10 p-2.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <BountyCardThumb card={selectedWantedCard} />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-black text-white">
                        #{selectedWantedCard.rank} {selectedWantedCard.name}
                      </p>
                      <p className="text-[10px] text-amber-200">
                        {selectedWantedRarity ? (isDe ? selectedWantedRarity.name_de : selectedWantedRarity.name_en) : ""} ·{" "}
                        {selectedWantedFinish
                          ? isDe
                            ? selectedWantedFinish.name_de
                            : selectedWantedFinish.name_en
                          : isDe
                            ? "Jedes Finish"
                            : "Any Finish"}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setWantedCardId("")}
                    className="rounded-lg border border-white/15 bg-black/30 p-1 text-slate-300 hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-white/10 py-3 text-center text-[11px] text-slate-500">
                  {isDe ? "Unten eine gesuchte Karte auswählen" : "Pick the card you want below"}
                </div>
              )}

              <div className="space-y-1.5">
                <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {isDe ? "Gewünschtes Finish" : "Required Finish"}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setWantedFinishId("")}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                      wantedFinishId === ""
                        ? "border-amber-400 bg-amber-500/20 text-amber-200"
                        : "border-white/10 bg-surface-950 text-slate-300 hover:text-white"
                    }`}
                  >
                    {isDe ? "Jedes Finish" : "Any Finish"}
                  </button>
                  {catalog.finishes.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setWantedFinishId(f.id)}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                        wantedFinishId === f.id
                          ? "border-amber-400 bg-amber-500/20 text-amber-200"
                          : "border-white/10 bg-surface-950 text-slate-300 hover:text-white"
                      }`}
                    >
                      {isDe ? f.name_de : f.name_en}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-500" />
                  <input
                    value={wantedSearch}
                    onChange={(e) => setWantedSearch(e.target.value)}
                    placeholder={isDe ? "Name oder Rang..." : "Name or #rank..."}
                    className="w-full rounded-xl border border-white/10 bg-surface-950 py-2 pl-8 pr-2.5 text-xs text-white focus:border-amber-400/60 focus:outline-none"
                  />
                </div>
                <select
                  value={wantedRarityFilter}
                  onChange={(e) => setWantedRarityFilter(e.target.value)}
                  className="rounded-xl border border-white/10 bg-surface-950 px-2.5 py-2 text-xs text-white focus:outline-none"
                >
                  <option value="">{isDe ? "Alle Seltenheiten" : "All Rarities"}</option>
                  {catalog.rarities.map((r) => (
                    <option key={r.id} value={r.id}>
                      {isDe ? r.name_de : r.name_en}
                    </option>
                  ))}
                </select>
              </div>

              <label className="inline-flex cursor-pointer items-center gap-2 text-[11px] text-slate-300">
                <input
                  type="checkbox"
                  checked={wantedUnownedOnly}
                  onChange={(e) => setWantedUnownedOnly(e.target.checked)}
                  className="h-3.5 w-3.5 accent-amber-500"
                />
                <span>{isDe ? "Nur fehlende Karten zeigen" : "Only show cards I don't own"}</span>
              </label>

              <div className="bommel-scroll max-h-64 space-y-1.5 overflow-y-auto pr-1">
                {pagedWantedCards.map((c) => {
                  const rar = rarityMap.get(c.rarity_id);
                  const active = wantedCardId === c.id;
                  const ownedCount = copyCountsByCardId.get(c.id) ?? 0;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setWantedCardId(c.id)}
                      className={`flex w-full items-center justify-between gap-2.5 rounded-xl border px-2.5 py-1.5 text-left transition ${
                        active
                          ? "border-amber-400 bg-amber-500/20 text-white"
                          : "border-white/[0.08] bg-surface-950/80 text-slate-300 hover:border-white/25"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <BountyCardThumb card={c} />
                        <div className="min-w-0">
                          <p className="truncate font-bold text-white">
                            #{c.rank} {c.name}
                          </p>
                          <p className="text-[10px] text-slate-400">
                            {rar ? (isDe ? rar.name_de : rar.name_en) : ""}
                            {ownedCount > 0 ? ` · ${isDe ? `Besitz: ${ownedCount}x` : `Owned: ${ownedCount}x`}` : ""}
                          </p>
                        </div>
                      </div>
                      {active && <Check className="h-4 w-4 shrink-0 text-amber-300" />}
                    </button>
                  );
                })}
              </div>

              {wantedTotalPages > 1 && (
                <div className="flex items-center justify-between pt-1 text-[11px] text-slate-400">
                  <button
                    type="button"
                    disabled={safeWantedPage <= 0}
                    onClick={() => setWantedPage((p) => Math.max(0, p - 1))}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-surface-950 px-2 py-1 font-bold text-slate-200 disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    {isDe ? "Zurück" : "Prev"}
                  </button>
                  <span className="font-mono font-bold">
                    {safeWantedPage + 1} / {wantedTotalPages}
                  </span>
                  <button
                    type="button"
                    disabled={safeWantedPage >= wantedTotalPages - 1}
                    onClick={() => setWantedPage((p) => Math.min(wantedTotalPages - 1, p + 1))}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-surface-950 px-2 py-1 font-bold text-slate-200 disabled:opacity-40"
                  >
                    {isDe ? "Weiter" : "Next"}
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>

            <div className="space-y-3.5 rounded-2xl border border-white/[0.08] bg-surface-900/60 p-3.5 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-black uppercase tracking-wider text-fuchsia-300">
                  {isDe ? "2. Dein Gebot (Coins & Karten)" : "2. Your Offer (Coins & Cards)"}
                </span>
                <span className="font-mono text-[11px] text-slate-400">
                  {isDe ? "Guthaben:" : "Balance:"}{" "}
                  <strong className="text-amber-300">
                    {isUnlimitedCoins ? "∞" : profile.bommel_coins.toLocaleString()}
                  </strong>
                </span>
              </div>

              <div className="space-y-2 rounded-xl border border-white/[0.07] bg-surface-950/75 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-bold text-slate-200">
                    <Coins className="h-3.5 w-3.5 text-amber-400" />
                    {isDe ? "BommelCoins Belohnung" : "BommelCoins Reward"}
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {[50, 100, 250, 500].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() =>
                          setRewardCoins((prev) =>
                            isUnlimitedCoins ? prev + amt : Math.min(profile.bommel_coins, prev + amt),
                          )
                        }
                        className="rounded-md border border-white/10 bg-surface-900 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-200 hover:border-amber-400/50"
                      >
                        +{amt}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setRewardCoins(0)}
                      className="rounded-md border border-white/10 bg-surface-900 px-2 py-0.5 text-[10px] font-bold text-slate-400 hover:text-white"
                    >
                      0
                    </button>
                  </div>
                </div>
                <input
                  type="number"
                  min={0}
                  max={maxCoins}
                  value={rewardCoins}
                  onChange={(e) => setRewardCoins(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full rounded-xl border border-white/10 bg-surface-900 px-3 py-2 font-mono text-sm font-bold text-amber-200 focus:border-amber-400/60 focus:outline-none"
                />
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-200">
                    {isDe
                      ? `Eigene Karten anbieten (${offeredIds.length}/5)`
                      : `Offer Cards (${offeredIds.length}/5)`}
                  </span>
                  <span className="font-mono text-[10px] text-slate-400">
                    {visibleOfferCopies.length} {isDe ? "wählbar" : "available"}
                    {unavailableCount > 0
                      ? ` · ${unavailableCount} ${isDe ? "gesperrt/belegt" : "locked/busy"}`
                      : ""}
                  </span>
                </div>

                {offeredIds.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 rounded-xl border border-fuchsia-400/30 bg-fuchsia-500/10 p-2">
                    {offeredIds.map((id) => {
                      const uc = myCopies.find((c) => c.id === id);
                      const card = uc ? cardMap.get(uc.card_id) : undefined;
                      const fin = uc ? finishMap.get(uc.finish_id) : undefined;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => toggleOfferedId(id)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-fuchsia-400/50 bg-black/40 px-2 py-1 text-[11px] font-bold text-fuchsia-100 hover:border-rose-400"
                        >
                          <span>
                            {card ? `#${card.rank} ${card.name}` : "Card"}
                            {fin && fin.tier_order > 0 ? ` (${isDe ? fin.name_de : fin.name_en})` : ""}
                          </span>
                          {uc && (
                            <span
                              className={`rounded border px-1 font-mono text-[9px] font-black ${getMintBadgeClass(uc.mint_number)}`}
                            >
                              #{uc.mint_number}
                            </span>
                          )}
                          <X className="h-3 w-3 text-rose-300" />
                        </button>
                      );
                    })}
                  </div>
                )}

                <SetLossWarningBox brokenSets={brokenSets} language={language} />

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                  <div className="relative sm:col-span-2">
                    <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-500" />
                    <input
                      value={offerSearch}
                      onChange={(e) => setOfferSearch(e.target.value)}
                      placeholder={isDe ? "Eigene Karten durchsuchen..." : "Search your cards..."}
                      className="w-full rounded-xl border border-white/10 bg-surface-950 py-2 pl-8 pr-2.5 text-xs text-white focus:border-fuchsia-400/60 focus:outline-none"
                    />
                  </div>
                  <select
                    value={offerRarityFilter}
                    onChange={(e) => setOfferRarityFilter(e.target.value)}
                    className="rounded-xl border border-white/10 bg-surface-950 px-2 py-2 text-xs text-white focus:outline-none"
                  >
                    <option value="">{isDe ? "Alle Seltenheiten" : "All Rarities"}</option>
                    {catalog.rarities.map((r) => (
                      <option key={r.id} value={r.id}>
                        {isDe ? r.name_de : r.name_en}
                      </option>
                    ))}
                  </select>
                  <select
                    value={offerSort}
                    onChange={(e) => setOfferSort(e.target.value as OfferSortMode)}
                    className="rounded-xl border border-white/10 bg-surface-950 px-2 py-2 text-xs text-white focus:outline-none"
                  >
                    <option value="newest">{isDe ? "Neueste zuerst" : "Newest Pulled"}</option>
                    <option value="rarity">{isDe ? "Seltenheit" : "Rarity"}</option>
                    <option value="rank">{isDe ? "Rang" : "Rank"}</option>
                    <option value="mint">Mint #</option>
                  </select>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="flex flex-wrap items-center gap-3">
                    <select
                      value={offerFinishFilter}
                      onChange={(e) => setOfferFinishFilter(e.target.value)}
                      className="rounded-lg border border-white/10 bg-surface-950 px-2 py-1 text-[11px] text-white focus:outline-none"
                    >
                      <option value="">{isDe ? "Alle Finishes" : "All Finishes"}</option>
                      {catalog.finishes.map((f) => (
                        <option key={f.id} value={f.id}>
                          {isDe ? f.name_de : f.name_en}
                        </option>
                      ))}
                    </select>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-slate-300">
                      <input
                        type="checkbox"
                        checked={offerDupesOnly}
                        onChange={(e) => setOfferDupesOnly(e.target.checked)}
                        className="h-3.5 w-3.5 accent-fuchsia-500"
                      />
                      <span>{isDe ? "Nur Duplikate" : "Dupes only"}</span>
                    </label>
                  </div>

                  {unavailableCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowUnavailable((v) => !v)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-bold transition ${
                        showUnavailable
                          ? "border-amber-400/50 bg-amber-500/15 text-amber-200"
                          : "border-white/10 bg-surface-950 text-slate-400 hover:text-white"
                      }`}
                    >
                      <Eye className="h-3 w-3" />
                      {showUnavailable
                        ? isDe
                          ? "Nicht verfügbare ausblenden"
                          : "Hide unavailable"
                        : isDe
                          ? `${unavailableCount} gesperrte/belegte zeigen`
                          : `Show ${unavailableCount} locked/busy`}
                    </button>
                  )}
                </div>

                {pagedOfferCopies.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-white/10 py-6 text-center text-[11px] text-slate-500">
                    {isSyncingInventory
                      ? isDe
                        ? "Lade aktuelle Sammlung..."
                        : "Syncing latest cards..."
                      : unavailableCount > 0 && !showUnavailable
                        ? isDe
                          ? `Keine wählbaren Kopien gefunden (${unavailableCount} sind als Favorit/Gesperrt/Tausch/Kopfgeld markiert).`
                          : `No available copies match (${unavailableCount} matching copies are favorited, locked, or already in a trade/bounty).`
                        : isDe
                          ? "Keine passenden Karten in deiner Sammlung."
                          : "No matching cards in your collection."}
                  </div>
                ) : (
                  <div className="bommel-scroll grid max-h-60 grid-cols-1 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2">
                    {pagedOfferCopies.map((uc) => {
                      const c = cardMap.get(uc.card_id);
                      const rar = c ? rarityMap.get(c.rarity_id) : undefined;
                      const f = finishMap.get(uc.finish_id);
                      const selected = offeredIds.includes(uc.id);
                      const unavailReason = unavailableReasonMap.get(uc.id);
                      const totalOwned = c ? copyCountsByCardId.get(c.id) ?? 1 : 1;

                      return (
                        <button
                          key={uc.id}
                          type="button"
                          disabled={Boolean(unavailReason)}
                          onClick={() => toggleOfferedId(uc.id)}
                          className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 text-left transition ${
                            unavailReason
                              ? "cursor-not-allowed border-white/[0.05] bg-surface-950/40 opacity-50"
                              : selected
                                ? "border-fuchsia-400 bg-fuchsia-500/20 text-white"
                                : "border-white/[0.08] bg-surface-950/80 text-slate-300 hover:border-white/25"
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            {c && <BountyCardThumb card={c} />}
                            <div className="min-w-0">
                              <p className="truncate font-bold text-white">
                                {c ? `#${c.rank} ${c.name}` : "Card"}
                              </p>
                              <div className="flex flex-wrap items-center gap-1 text-[10px] text-slate-400">
                                <span>{rar ? (isDe ? rar.name_de : rar.name_en) : ""}</span>
                                {f && f.tier_order > 0 && (
                                  <span className="inline-flex items-center gap-0.5 font-bold text-fuchsia-300">
                                    <Sparkles className="h-2.5 w-2.5" />
                                    {isDe ? f.name_de : f.name_en}
                                  </span>
                                )}
                                {totalOwned > 1 && <span className="font-mono text-slate-500">({totalOwned}x)</span>}
                              </div>
                            </div>
                          </div>

                          <div className="flex shrink-0 flex-col items-end gap-0.5">
                            <span
                              className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-black ${getMintBadgeClass(uc.mint_number)}`}
                            >
                              #{uc.mint_number}
                            </span>
                            {unavailReason && (
                              <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-amber-300">
                                {unavailReason === "favorite" ? (
                                  <Heart className="h-2.5 w-2.5" />
                                ) : (
                                  <Lock className="h-2.5 w-2.5" />
                                )}
                                {reasonLabel(unavailReason)}
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {offerTotalPages > 1 && (
                  <div className="flex items-center justify-between pt-1 text-[11px] text-slate-400">
                    <button
                      type="button"
                      disabled={safeOfferPage <= 0}
                      onClick={() => setOfferPage((p) => Math.max(0, p - 1))}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-surface-950 px-2 py-1 font-bold text-slate-200 disabled:opacity-40"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                      {isDe ? "Zurück" : "Prev"}
                    </button>
                    <span className="font-mono font-bold">
                      {safeOfferPage + 1} / {offerTotalPages}
                    </span>
                    <button
                      type="button"
                      disabled={safeOfferPage >= offerTotalPages - 1}
                      onClick={() => setOfferPage((p) => Math.min(offerTotalPages - 1, p + 1))}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-surface-950 px-2 py-1 font-bold text-slate-200 disabled:opacity-40"
                    >
                      {isDe ? "Weiter" : "Next"}
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>

              <label className="block space-y-1">
                <span className="font-bold text-slate-300">
                  {isDe ? "Notiz (optional)" : "Short Note (optional)"}
                </span>
                <input
                  maxLength={140}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={isDe ? "z.B. Suche niedrigen Mint!" : "e.g. Need this for my set!"}
                  className="w-full rounded-xl border border-white/10 bg-surface-950 px-3 py-2 text-white focus:outline-none"
                />
              </label>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] bg-surface-950/85 px-4 py-3 sm:px-5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
            <span className="font-bold text-amber-300">
              {selectedWantedCard ? `#${selectedWantedCard.rank} ${selectedWantedCard.name}` : isDe ? "Keine Karte" : "No Card"}
            </span>
            <ArrowLeftRight className="h-3.5 w-3.5 text-slate-500" />
            <span className="font-mono font-bold text-emerald-300">
              {effectiveCoins.toLocaleString()} Coins
              {offeredIds.length > 0 ? ` + ${offeredIds.length} ${isDe ? "Karte(n)" : "card(s)"}` : ""}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-white/10 bg-surface-800 px-4 py-2 font-bold text-slate-300 hover:bg-surface-700"
            >
              {isDe ? "Abbrechen" : "Cancel"}
            </button>
            <button
              type="button"
              disabled={!canPost}
              onClick={() =>
                onSubmit({
                  wantedCardId,
                  wantedFinishId: wantedFinishId || null,
                  rewardCoins: effectiveCoins,
                  offeredUserCardIds: offeredIds,
                  note: note.trim() || null,
                })
              }
              className="rounded-xl bg-gradient-to-r from-[#f06449] via-[#f58a3c] to-[#f7b733] px-5 py-2 font-extrabold text-surface-950 hover:brightness-110 disabled:opacity-45"
            >
              {isSubmitting
                ? isDe
                  ? "Wird erstellt..."
                  : "Posting..."
                : isDe
                  ? "Kopfgeld erstellen"
                  : "Post Bounty"}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
