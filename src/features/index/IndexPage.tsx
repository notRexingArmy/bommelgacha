import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { PageLoadState } from "@/components/common/PageLoadState";
import { CardDetailModal } from "@/features/collection/CardDetailModal";
import { useCatalog } from "@/hooks/useCatalog";
import { useCollectionData } from "@/hooks/useCollectionData";
import { collectionService } from "@/services/collectionService";
import { useUiStore } from "@/stores/uiStore";
import type { CardRecord, ProfileRecord } from "@/types/domain";
import { IndexFilters, type IndexFilterState } from "./IndexFilters";
import { OwnersModal } from "./OwnersModal";
import { VirtualizedIndexTable, type IndexRowData } from "./VirtualizedIndexTable";

export function IndexPage({ profile }: { profile: ProfileRecord }) {
  const { t } = useTranslation();
  const setCardRequestModalOpen = useUiStore((s) => s.setCardRequestModalOpen);
  const debugSimulateUndiscoveredSecret = useUiStore((s) => s.debugSimulateUndiscoveredSecret);
  const setDebugSimulateUndiscoveredSecret = useUiStore((s) => s.setDebugSimulateUndiscoveredSecret);
  const effectiveAdminView = profile.role === "admin" && !debugSimulateUndiscoveredSecret;
  const catalogQuery = useCatalog();
  const { userCards, pendingTradeSet, toggleFavorite, dismantleCard } = useCollectionData(profile.id);

  const [filters, setFilters] = useState<IndexFilterState>({
    search: "",
    sortBy: "rank_asc",
    ownership: "all",
    variantFilter: "all",
    selectedRarities: [],
  });
  const [detailCard, setDetailCard] = useState<CardRecord | null>(null);
  const [ownersCard, setOwnersCard] = useState<CardRecord | null>(null);

  const globalCollectedQuery = useQuery({
    queryKey: ["global-collected-card-ids", filters.variantFilter],
    queryFn: () =>
      collectionService.fetchGloballyCollectedCardIds(
        filters.variantFilter === "all" ? null : filters.variantFilter,
      ),
    enabled: filters.sortBy === "rarest_collected",
    staleTime: 1000 * 60 * 3,
  });

  const globalCollectedSet = useMemo(
    () => new Set(globalCollectedQuery.data ?? []),
    [globalCollectedQuery.data],
  );

  const catalog = catalogQuery.data;

  const rows = useMemo<IndexRowData[]>(() => {
    if (!catalog) return [];
    const rarityMap = new Map(catalog.rarities.map((r) => [r.id, r]));
    const ownedByCard = new Map<string, { total: number; byFinish: Record<string, number> }>();

    for (const uc of userCards.data ?? []) {
      const entry = ownedByCard.get(uc.card_id) ?? { total: 0, byFinish: {} };
      entry.total += 1;
      entry.byFinish[uc.finish_id] = (entry.byFinish[uc.finish_id] ?? 0) + 1;
      ownedByCard.set(uc.card_id, entry);
    }

    const q = filters.search.trim().toLowerCase();

    return catalog.cards
      .filter((c) => !c.is_hidden)
      .map((card) => {
        const rarity = rarityMap.get(card.rarity_id);
        if (!rarity) return null;
        if (rarity.is_secret && (debugSimulateUndiscoveredSecret || (!card.first_discovered_at && !effectiveAdminView))) return null;
        const owned = ownedByCard.get(card.id) ?? { total: 0, byFinish: {} };
        return {
          card,
          rarity,
          totalOwned: owned.total,
          ownedFinishes: owned.byFinish,
        };
      })
      .filter((row): row is IndexRowData => {
        if (!row) return false;
        const sourceLabel = (row.card.source_label ?? "").toLowerCase();
        const publisherName = (
          row.card.source_user_id ? catalog.sourceUsers?.[row.card.source_user_id] ?? "" : ""
        ).toLowerCase();
        if (
          q &&
          !row.card.name.toLowerCase().includes(q) &&
          !String(row.card.rank).includes(q) &&
          !`#${row.card.rank}`.includes(q) &&
          !sourceLabel.includes(q) &&
          !publisherName.includes(q)
        ) {
          return false;
        }
        if (filters.selectedRarities.length > 0 && !filters.selectedRarities.includes(row.rarity.id)) {
          return false;
        }
        const ownsMatching =
          filters.variantFilter === "all"
            ? row.totalOwned > 0
            : (row.ownedFinishes[filters.variantFilter] ?? 0) > 0;
        if (filters.ownership === "owned" && !ownsMatching) return false;
        if (filters.ownership === "missing" && ownsMatching) return false;
        if (filters.sortBy === "rarest_collected" && !globalCollectedSet.has(row.card.id)) return false;
        if (
          filters.variantFilter !== "all" &&
          filters.ownership === "all" &&
          filters.sortBy !== "rarest_collected" &&
          !ownsMatching
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (filters.sortBy === "rank_desc") return b.card.rank - a.card.rank;
        if (filters.sortBy === "name_asc") return a.card.name.localeCompare(b.card.name);
        return a.card.rank - b.card.rank;
      });
  }, [catalog, userCards.data, filters, globalCollectedSet, effectiveAdminView, debugSimulateUndiscoveredSecret]);

  if (catalogQuery.error || !catalog) {
    return (
      <PageLoadState
        context="INDEX_LOAD"
        error={catalogQuery.error}
        onRetry={() => void catalogQuery.refetch()}
      />
    );
  }

  const rarityById = new Map(catalog.rarities.map((r) => [r.id, r]));
  const visibleCount = catalog.cards.filter((c) => {
    if (c.is_hidden) return false;
    const rar = rarityById.get(c.rarity_id);
    if (rar?.is_secret && (debugSimulateUndiscoveredSecret || (!c.first_discovered_at && !effectiveAdminView))) return false;
    return true;
  }).length;

  return (
    <div className="w-full space-y-4 px-6 py-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-white">{t("index.title")}</h1>
          <p className="mt-0.5 text-xs text-slate-400">
            {t("index.subtitle", { count: visibleCount, version: catalog.catalogVersion })}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCardRequestModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/45 bg-amber-500/15 px-3.5 py-2 text-xs font-extrabold text-amber-200 transition hover:bg-amber-500/25"
        >
          <Plus className="h-3.5 w-3.5" />
          {t("menu.requestCard")}
        </button>
      </div>

      {profile.role === "admin" && debugSimulateUndiscoveredSecret && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-purple-500/40 bg-purple-950/35 px-4 py-2.5 text-xs text-purple-100">
          <span className="font-semibold">
            {useUiStore.getState().language === "de"
              ? "Admin-Vorschau aktiv: „???“-Slot wird vor der Erstentdeckung simuliert."
              : "Admin Preview Active: Simulating pre-discovery '???' Secret teaser state."}
          </span>
          <button
            type="button"
            onClick={() => setDebugSimulateUndiscoveredSecret(false)}
            className="rounded-lg bg-purple-500 px-3 py-1 font-extrabold text-surface-950 hover:bg-purple-400"
          >
            {useUiStore.getState().language === "de"
              ? "Live-Entdeckung simulieren"
              : "Simulate Live Discovery"}
          </button>
        </div>
      )}

      <IndexFilters
        catalog={catalog}
        isAdmin={profile.role === "admin"}
        state={filters}
        onChange={(patch) => setFilters((prev) => ({ ...prev, ...patch }))}
      />

      <VirtualizedIndexTable
        rows={rows}
        finishes={catalog.finishes}
        sourceUsers={catalog.sourceUsers}
        onSelectCard={setDetailCard}
        onOpenOwners={setOwnersCard}
      />

      {detailCard && (
        <CardDetailModal
          card={detailCard}
          catalog={catalog}
          copies={(userCards.data ?? []).filter((uc) => uc.card_id === detailCard.id)}
          pendingTradeSet={pendingTradeSet}
          isOwnCollection
          currentUserId={profile.id}
          ownerUserId={profile.id}
          isMutating={toggleFavorite.isPending || dismantleCard.isPending}
          onClose={() => setDetailCard(null)}
          onToggleFavorite={(copy) =>
            toggleFavorite.mutate({ userCardId: copy.id, nextValue: !copy.is_favorite })
          }
          onDismantle={(copy) => dismantleCard.mutate(copy.id)}
          onOpenOwners={setOwnersCard}
        />
      )}

      {ownersCard && (
        <OwnersModal
          card={ownersCard}
          catalog={catalog}
          currentUserId={profile.id}
          onClose={() => setOwnersCard(null)}
        />
      )}
    </div>
  );
}