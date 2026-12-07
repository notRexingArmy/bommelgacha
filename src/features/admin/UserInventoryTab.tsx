import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Gift,
  Layers,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Square,
  Trash2,
  X,
} from "lucide-react";
import { getMintBadgeClass } from "@/components/card/mintUtils";
import { PageLoadState } from "@/components/common/PageLoadState";
import { useCardImage } from "@/hooks/useCardImage";
import { useInView } from "@/hooks/useInView";
import { collectionService } from "@/services/collectionService";
import { useToastStore } from "@/stores/toastStore";
import { useUiStore } from "@/stores/uiStore";
import type { CardRecord, CatalogSnapshot } from "@/types/domain";

const INVENTORY_PAGE_SIZE = 50;

function InventoryRowThumb({ card }: { card: CardRecord }) {
  const { ref, hasEnteredView } = useInView<HTMLDivElement>("160px");
  const { src } = useCardImage(card, "thumb", hasEnteredView);

  return (
    <div ref={ref} className="h-9 w-16 shrink-0 overflow-hidden rounded-lg bg-surface-900 ring-1 ring-white/10">
      {src ? (
        <img src={src} alt={card.name} loading="lazy" decoding="async" className="h-full w-full object-cover" />
      ) : (
        <div className="flex h-full w-full items-center justify-center font-mono text-[10px] font-bold text-slate-600">
          #{card.rank}
        </div>
      )}
    </div>
  );
}

export function UserInventoryTab({
  catalog,
  targetUserId,
  targetUsername,
  isPending,
  onModerate,
}: {
  catalog: CatalogSnapshot;
  targetUserId: string;
  targetUsername: string;
  isPending: boolean;
  onModerate: (action: string, payload: Record<string, unknown>, successMessage: string) => void;
}) {
  const language = useUiStore((s) => s.language);
  const pushToast = useToastStore((s) => s.push);
  const isDe = language === "de";

  const inventoryQuery = useQuery({
    queryKey: ["user-cards", targetUserId],
    queryFn: () => collectionService.fetchUserCards(targetUserId),
    enabled: Boolean(targetUserId),
    staleTime: 20_000,
  });

  const [grantSearch, setGrantSearch] = useState("");
  const [grantCardId, setGrantCardId] = useState(() => catalog.cards[0]?.id ?? "");
  const [grantFinishId, setGrantFinishId] = useState(() => catalog.finishes[0]?.id ?? "");
  const [grantMint, setGrantMint] = useState("");
  const [grantQuantity, setGrantQuantity] = useState(1);

  const [invSearch, setInvSearch] = useState("");
  const [rarityFilter, setRarityFilter] = useState("__all__");
  const [finishFilter, setFinishFilter] = useState("__all__");
  const [sortBy, setSortBy] = useState<"rank_asc" | "rank_desc" | "mint_asc" | "newest" | "name_asc">("rank_asc");
  const [page, setPage] = useState(0);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [confirmBulkRemove, setConfirmBulkRemove] = useState(false);

  useEffect(() => {
    setPage(0);
    setSelectedIds(new Set());
    setConfirmRemoveId(null);
    setConfirmBulkRemove(false);
  }, [targetUserId]);

  useEffect(() => {
    setPage(0);
  }, [invSearch, rarityFilter, finishFilter, sortBy]);

  const cardMap = useMemo(() => new Map(catalog.cards.map((c) => [c.id, c])), [catalog.cards]);
  const rarityMap = useMemo(() => new Map(catalog.rarities.map((r) => [r.id, r])), [catalog.rarities]);
  const finishMap = useMemo(() => new Map(catalog.finishes.map((f) => [f.id, f])), [catalog.finishes]);
  const sortedRarities = useMemo(
    () => [...catalog.rarities].sort((a, b) => a.sort_order - b.sort_order),
    [catalog.rarities],
  );
  const sortedFinishes = useMemo(
    () => [...catalog.finishes].sort((a, b) => a.tier_order - b.tier_order),
    [catalog.finishes],
  );

  const filteredGrantCards = useMemo(() => {
    const q = grantSearch.trim().toLowerCase();
    const list = catalog.cards.filter((c) => c.status === "active").sort((a, b) => a.rank - b.rank);
    if (!q) return list;
    return list.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        String(c.rank).includes(q) ||
        `#${c.rank}`.includes(q),
    );
  }, [catalog.cards, grantSearch]);

  useEffect(() => {
    if (filteredGrantCards.length > 0 && !filteredGrantCards.some((c) => c.id === grantCardId)) {
      setGrantCardId(filteredGrantCards[0].id);
    }
  }, [filteredGrantCards, grantCardId]);

  const copies = inventoryQuery.data ?? [];
  const uniqueCardCount = useMemo(() => new Set(copies.map((c) => c.card_id)).size, [copies]);

  const filteredCopies = useMemo(() => {
    const q = invSearch.trim().toLowerCase();
    const list = copies.filter((copy) => {
      const card = cardMap.get(copy.card_id);
      const finish = finishMap.get(copy.finish_id);
      if (rarityFilter !== "__all__" && card?.rarity_id !== rarityFilter) return false;
      if (finishFilter !== "__all__" && copy.finish_id !== finishFilter) return false;
      if (!q) return true;
      return (
        (card?.name ?? "").toLowerCase().includes(q) ||
        String(card?.rank ?? "").includes(q) ||
        `#${card?.rank ?? ""}`.includes(q) ||
        String(copy.mint_number).includes(q) ||
        `#${copy.mint_number}`.includes(q) ||
        (finish?.name_en ?? "").toLowerCase().includes(q) ||
        (finish?.name_de ?? "").toLowerCase().includes(q) ||
        (finish?.slug ?? "").toLowerCase().includes(q) ||
        (copy.origin ?? "").toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      const cardA = cardMap.get(a.card_id);
      const cardB = cardMap.get(b.card_id);
      if (sortBy === "rank_desc") {
        const diff = (cardB?.rank ?? 999999) - (cardA?.rank ?? 999999);
        return diff !== 0 ? diff : a.mint_number - b.mint_number;
      }
      if (sortBy === "mint_asc") {
        const diff = a.mint_number - b.mint_number;
        return diff !== 0 ? diff : (cardA?.rank ?? 999999) - (cardB?.rank ?? 999999);
      }
      if (sortBy === "newest") {
        return new Date(b.obtained_at).getTime() - new Date(a.obtained_at).getTime();
      }
      if (sortBy === "name_asc") {
        const diff = (cardA?.name ?? "").localeCompare(cardB?.name ?? "");
        return diff !== 0 ? diff : a.mint_number - b.mint_number;
      }
      const diff = (cardA?.rank ?? 999999) - (cardB?.rank ?? 999999);
      return diff !== 0 ? diff : a.mint_number - b.mint_number;
    });
  }, [copies, cardMap, finishMap, rarityFilter, finishFilter, invSearch, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredCopies.length / INVENTORY_PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pagedCopies = filteredCopies.slice(
    safePage * INVENTORY_PAGE_SIZE,
    (safePage + 1) * INVENTORY_PAGE_SIZE,
  );

  const toggleSelect = (id: string) => {
    setConfirmBulkRemove(false);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectPage = () => {
    setConfirmBulkRemove(false);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const copy of pagedCopies) next.add(copy.id);
      return next;
    });
  };

  const handleGiveCards = () => {
    if (!grantCardId) return;
    const card = cardMap.get(grantCardId);
    const finish = finishMap.get(grantFinishId);
    const qty = Math.min(20, Math.max(1, Math.floor(Number(grantQuantity) || 1)));
    const parsedMint = grantMint.trim() ? Math.floor(Number(grantMint.trim())) : null;
    if (parsedMint !== null && (!Number.isFinite(parsedMint) || parsedMint < 1)) {
      pushToast(isDe ? "Mint-Nummer muss mindestens 1 sein" : "Mint number must be at least 1", "error");
      return;
    }

    const payload: Record<string, unknown> = {
      card_id: grantCardId,
      finish_id: grantFinishId,
      quantity: qty,
    };
    if (parsedMint !== null) {
      payload.mint_number = parsedMint;
    }

    onModerate(
      "grant_card",
      payload,
      isDe
        ? `${qty}× #${card?.rank ?? "?"} ${card?.name ?? ""} (${finish?.name_de ?? ""}) an ${targetUsername} vergeben`
        : `Granted ${qty}× #${card?.rank ?? "?"} ${card?.name ?? ""} (${finish?.name_en ?? ""}) to ${targetUsername}`,
    );
    setGrantMint("");
  };

  const handleBulkRemove = () => {
    if (selectedIds.size === 0) return;
    const ids = Array.from(selectedIds);
    onModerate(
      "remove_cards_bulk",
      { user_card_ids: ids },
      isDe
        ? `${ids.length} Karte(n) aus ${targetUsername}s Inventar entfernt`
        : `Removed ${ids.length} card(s) from ${targetUsername}'s inventory`,
    );
    setSelectedIds(new Set());
    setConfirmBulkRemove(false);
  };

  return (
    <div className="space-y-4">
      <div className="space-y-3 rounded-2xl border border-white/10 bg-surface-950 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-2 text-sm font-extrabold text-white">
            <Gift className="h-4 w-4 text-emerald-400" />
            {isDe ? "Karten ins Inventar geben" : "Give Card(s) to Inventory"}
          </p>
          <span className="text-[11px] text-slate-400">
            {isDe
              ? "Optionale Mint # verschiebt bestehende Mints nach oben"
              : "Optional Mint # shifts existing mints upward"}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-[180px_1fr_140px_110px_90px_auto]">
          <input
            value={grantSearch}
            onChange={(e) => setGrantSearch(e.target.value)}
            placeholder={isDe ? "Karte / #Rang..." : "Card / #rank..."}
            className="rounded-lg border border-white/10 bg-surface-900 px-3 py-2 text-white"
          />
          <select
            value={grantCardId}
            onChange={(e) => setGrantCardId(e.target.value)}
            className="rounded-lg border border-white/10 bg-surface-900 px-3 py-2 text-white"
          >
            {filteredGrantCards.map((c) => (
              <option key={c.id} value={c.id}>
                #{c.rank} · {c.name}
              </option>
            ))}
          </select>
          <select
            value={grantFinishId}
            onChange={(e) => setGrantFinishId(e.target.value)}
            className="rounded-lg border border-white/10 bg-surface-900 px-3 py-2 text-white"
          >
            {sortedFinishes.map((f) => (
              <option key={f.id} value={f.id}>
                {isDe ? f.name_de : f.name_en}
              </option>
            ))}
          </select>
          <input
            type="number"
            min={1}
            value={grantMint}
            onChange={(e) => setGrantMint(e.target.value)}
            placeholder={isDe ? "Mint # (auto)" : "Mint # (auto)"}
            className="rounded-lg border border-white/10 bg-surface-900 px-3 py-2 text-white"
          />
          <input
            type="number"
            min={1}
            max={20}
            value={grantQuantity}
            onChange={(e) => setGrantQuantity(Math.min(20, Math.max(1, Number(e.target.value) || 1)))}
            title={isDe ? "Anzahl (1–20)" : "Quantity (1–20)"}
            className="rounded-lg border border-white/10 bg-surface-900 px-3 py-2 font-mono text-white"
          />
          <button
            type="button"
            disabled={isPending || !grantCardId}
            onClick={handleGiveCards}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 font-bold text-white hover:bg-emerald-500 disabled:opacity-45"
          >
            <Plus className="h-3.5 w-3.5" />
            {isDe ? "Geben" : "Give"}
          </button>
        </div>
      </div>

      <div className="space-y-3 rounded-2xl border border-white/10 bg-surface-950 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Layers className="h-4 w-4 text-amber-400" />
            <span className="text-sm font-extrabold text-white">
              {isDe ? `Inventar von ${targetUsername}` : `${targetUsername}'s Inventory`}
            </span>
            <span className="rounded-full bg-white/10 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-300">
              {copies.length} {isDe ? "Kopien" : "copies"} · {uniqueCardCount} {isDe ? "einzigartig" : "unique"}
            </span>
            {filteredCopies.length !== copies.length && (
              <span className="rounded-full bg-amber-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-300">
                {filteredCopies.length} {isDe ? "gefiltert" : "filtered"}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => void inventoryQuery.refetch()}
            disabled={inventoryQuery.isFetching}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-surface-900 px-2.5 py-1.5 font-semibold text-slate-300 hover:bg-surface-800 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${inventoryQuery.isFetching ? "animate-spin" : ""}`} />
            {isDe ? "Aktualisieren" : "Refresh"}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-2 md:grid-cols-[1fr_170px_150px_150px]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              value={invSearch}
              onChange={(e) => setInvSearch(e.target.value)}
              placeholder={isDe ? "Name, #Rang, #Mint, Variante..." : "Name, #rank, #mint, finish..."}
              className="w-full rounded-lg border border-white/10 bg-surface-900 py-2 pl-8 pr-3 text-white"
            />
          </div>

          <select
            value={rarityFilter}
            onChange={(e) => setRarityFilter(e.target.value)}
            className="rounded-lg border border-white/10 bg-surface-900 px-3 py-2 text-white"
          >
            <option value="__all__">{isDe ? "Alle Seltenheiten" : "All Rarities"}</option>
            {sortedRarities.map((r) => (
              <option key={r.id} value={r.id}>
                {isDe ? r.name_de : r.name_en}
              </option>
            ))}
          </select>

          <select
            value={finishFilter}
            onChange={(e) => setFinishFilter(e.target.value)}
            className="rounded-lg border border-white/10 bg-surface-900 px-3 py-2 text-white"
          >
            <option value="__all__">{isDe ? "Alle Varianten" : "All Finishes"}</option>
            {sortedFinishes.map((f) => (
              <option key={f.id} value={f.id}>
                {isDe ? f.name_de : f.name_en}
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="rounded-lg border border-white/10 bg-surface-900 px-3 py-2 text-white"
          >
            <option value="rank_asc">{isDe ? "Rang ↑" : "Rank ↑"}</option>
            <option value="rank_desc">{isDe ? "Rang ↓" : "Rank ↓"}</option>
            <option value="mint_asc">{isDe ? "Mint # ↑" : "Mint # ↑"}</option>
            <option value="newest">{isDe ? "Neueste zuerst" : "Newest first"}</option>
            <option value="name_asc">{isDe ? "Name A–Z" : "Name A–Z"}</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-surface-900/70 px-3 py-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={selectPage}
              disabled={pagedCopies.length === 0}
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-surface-950 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-surface-800 disabled:opacity-40"
            >
              <CheckSquare className="h-3 w-3 text-amber-300" />
              {isDe ? `Seite auswählen (${pagedCopies.length})` : `Select Page (${pagedCopies.length})`}
            </button>
            {selectedIds.size > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSelectedIds(new Set());
                  setConfirmBulkRemove(false);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-surface-950 px-2.5 py-1 text-[11px] font-semibold text-slate-400 hover:text-white"
              >
                <X className="h-3 w-3" />
                {isDe ? "Auswahl leeren" : "Clear"}
              </button>
            )}
          </div>

          {selectedIds.size > 0 && (
            <div className="flex items-center gap-1.5">
              {confirmBulkRemove ? (
                <>
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={handleBulkRemove}
                    className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-rose-500 disabled:opacity-45"
                  >
                    <Trash2 className="h-3 w-3" />
                    {isDe ? `${selectedIds.size} wirklich entfernen` : `Confirm Remove (${selectedIds.size})`}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmBulkRemove(false)}
                    className="rounded-lg border border-white/10 bg-surface-950 px-2.5 py-1 text-[11px] font-semibold text-slate-300 hover:bg-surface-800"
                  >
                    {isDe ? "Abbrechen" : "Cancel"}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => setConfirmBulkRemove(true)}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 py-1 text-[11px] font-bold text-rose-200 hover:bg-rose-900/50 disabled:opacity-45"
                >
                  <Trash2 className="h-3 w-3" />
                  {isDe ? `Ausgewählte entfernen (${selectedIds.size})` : `Remove Selected (${selectedIds.size})`}
                </button>
              )}
            </div>
          )}
        </div>

        {inventoryQuery.isPending ? (
          <PageLoadState
            context="ADMIN_USER_INVENTORY"
            label={isDe ? "Inventar wird geladen..." : "Loading player inventory..."}
          />
        ) : inventoryQuery.error ? (
          <PageLoadState
            context="ADMIN_USER_INVENTORY"
            error={inventoryQuery.error}
            onRetry={() => void inventoryQuery.refetch()}
          />
        ) : filteredCopies.length === 0 ? (
          <p className="py-8 text-center text-slate-500">
            {isDe ? "Keine passenden Karten im Inventar." : "No matching cards in inventory."}
          </p>
        ) : (
          <div className="bommel-scroll max-h-[480px] space-y-1.5 overflow-y-auto pr-1">
            {pagedCopies.map((copy) => {
              const card = cardMap.get(copy.card_id);
              const rarity = card ? rarityMap.get(card.rarity_id) : undefined;
              const finish = finishMap.get(copy.finish_id);
              const isSelected = selectedIds.has(copy.id);
              const isConfirming = confirmRemoveId === copy.id;
              const cfg = (rarity?.style_config ?? {}) as Record<string, unknown>;
              const rarityDot = String(cfg.color ?? cfg.badgeText ?? cfg.defaultColor ?? "#94a3b8");

              return (
                <div
                  key={copy.id}
                  onClick={() => toggleSelect(copy.id)}
                  className={`flex cursor-pointer flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 transition ${
                    isSelected
                      ? "border-amber-400/55 bg-amber-500/10"
                      : "border-white/[0.06] bg-surface-900/75 hover:border-white/15"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="shrink-0 text-slate-400">
                      {isSelected ? <CheckSquare className="h-4 w-4 text-amber-400" /> : <Square className="h-4 w-4" />}
                    </span>
                    {card ? (
                      <InventoryRowThumb card={card} />
                    ) : (
                      <div className="flex h-9 w-16 shrink-0 items-center justify-center rounded-lg bg-surface-900 font-mono text-[10px] text-slate-500">
                        ?
                      </div>
                    )}
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono font-bold text-slate-400">#{card?.rank ?? copy.rank_when_obtained}</span>
                        <span className="truncate font-bold text-white">{card?.name ?? copy.card_id}</span>
                        {rarity && (
                          <span className="inline-flex items-center gap-1 rounded bg-surface-800 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-300">
                            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: rarityDot }} />
                            {isDe ? rarity.name_de : rarity.name_en}
                          </span>
                        )}
                        {finish && (
                          <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-slate-200">
                            {isDe ? finish.name_de : finish.name_en}
                          </span>
                        )}
                        <span
                          className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-black ${getMintBadgeClass(copy.mint_number)}`}
                        >
                          Mint #{copy.mint_number}
                        </span>
                        {copy.is_locked && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                            <Lock className="h-2.5 w-2.5" />
                            {isDe ? "Gesperrt" : "Locked"}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500">
                        {copy.origin} · {new Date(copy.obtained_at).toLocaleDateString()}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      disabled={isPending}
                      title={isDe ? "+1 Kopie hinzufügen" : "Grant +1 copy"}
                      onClick={() =>
                        onModerate(
                          "grant_card",
                          { card_id: copy.card_id, finish_id: copy.finish_id, quantity: 1 },
                          isDe
                            ? `+1× #${card?.rank ?? "?"} ${card?.name ?? ""} an ${targetUsername} vergeben`
                            : `Granted +1× #${card?.rank ?? "?"} ${card?.name ?? ""} to ${targetUsername}`,
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2 py-1 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/20 disabled:opacity-45"
                    >
                      <Plus className="h-3 w-3" />1
                    </button>

                    {isConfirming ? (
                      <>
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => {
                            onModerate(
                              "remove_card",
                              { user_card_id: copy.id },
                              isDe
                                ? `#${card?.rank ?? "?"} ${card?.name ?? ""} (Mint #${copy.mint_number}) entfernt`
                                : `Removed #${card?.rank ?? "?"} ${card?.name ?? ""} (Mint #${copy.mint_number})`,
                            );
                            setConfirmRemoveId(null);
                          }}
                          className="rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-500 disabled:opacity-45"
                        >
                          {isDe ? "Bestätigen" : "Confirm"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmRemoveId(null)}
                          className="rounded-lg border border-white/10 bg-surface-800 px-2 py-1 text-[11px] font-semibold text-slate-300 hover:bg-surface-700"
                        >
                          {isDe ? "Abbr." : "Cancel"}
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => setConfirmRemoveId(copy.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-950/35 px-2.5 py-1 text-[11px] font-semibold text-rose-200 hover:bg-rose-900/50 disabled:opacity-45"
                      >
                        <Trash2 className="h-3 w-3" />
                        {isDe ? "Entfernen" : "Remove"}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {totalPages > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-surface-900/70 px-3 py-2 text-[11px]">
            <span className="text-slate-400">
              {isDe
                ? `Zeige ${safePage * INVENTORY_PAGE_SIZE + 1}–${Math.min(filteredCopies.length, (safePage + 1) * INVENTORY_PAGE_SIZE)} von ${filteredCopies.length}`
                : `Showing ${safePage * INVENTORY_PAGE_SIZE + 1}–${Math.min(filteredCopies.length, (safePage + 1) * INVENTORY_PAGE_SIZE)} of ${filteredCopies.length}`}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                disabled={safePage === 0}
                className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-surface-950 px-2.5 py-1 font-semibold text-slate-200 hover:bg-surface-800 disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                {isDe ? "Zurück" : "Prev"}
              </button>
              <span className="px-2 font-mono font-bold text-slate-300">
                {safePage + 1} / {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                disabled={safePage >= totalPages - 1}
                className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-surface-950 px-2.5 py-1 font-semibold text-slate-200 hover:bg-surface-800 disabled:opacity-40"
              >
                {isDe ? "Weiter" : "Next"}
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
