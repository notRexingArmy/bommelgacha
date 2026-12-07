import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { useTranslation } from "react-i18next";
import { PageLoadState } from "@/components/common/PageLoadState";
import { ProgressStrip } from "@/features/home/ProgressStrip";
import { OwnersModal } from "@/features/index/OwnersModal";
import { useCatalog } from "@/hooks/useCatalog";
import { useCollectionData } from "@/hooks/useCollectionData";
import { collectionService } from "@/services/collectionService";
import { useUiStore } from "@/stores/uiStore";
import type { CardRecord, ProfileRecord } from "@/types/domain";
import { BulkDismantleModal } from "./BulkDismantleModal";
import { CardDetailModal } from "./CardDetailModal";
import { CollectionFilters, type CollectionFilterState } from "./CollectionFilters";
import { buildCollectionItems, sortCollectionItems } from "./collectionUtils";
import { VirtualizedCollectionGrid } from "./VirtualizedCollectionGrid";

export function CollectionPage({ profile }: { profile: ProfileRecord }) {
  const { t } = useTranslation();
  const language = useUiStore((s) => s.language);
  const viewingUserId = useUiStore((s) => s.viewingCollectionUserId);
  const setActiveTab = useUiStore((s) => s.setActiveTab);

  const targetUserId = viewingUserId ?? profile.id;
  const isOwn = targetUserId === profile.id;

  const catalogQuery = useCatalog();
  const { userCards, userStats, pendingTradeSet, toggleFavorite, dismantleCard, bulkDismantle } =
    useCollectionData(targetUserId);

  const viewedProfileQuery = useQuery({
    queryKey: ["profile-view", targetUserId],
    queryFn: () => collectionService.fetchProfileById(targetUserId),
    enabled: !isOwn,
  });

  const defaultLayout = useUiStore((s) => s.defaultCollectionLayout);

  const [filters, setFilters] = useState<CollectionFilterState>({
    search: "",
    sortBy: "rank_asc",
    showMode: "owned",
    variantFilter: "all",
    rankFrom: "",
    rankTo: "",
    sourceFilter: "",
    favoritesOnly: false,
    duplicatesOnly: false,
    selectedRarities: [],
    density: defaultLayout,
  });

  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [ownersCard, setOwnersCard] = useState<CardRecord | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);

  const catalog = catalogQuery.data;
  const targetProfile = isOwn ? profile : viewedProfileQuery.data;

  const canSeeSecret = useMemo(() => {
    if (profile.role === "admin" || targetProfile?.has_unlocked_secret) return true;
    if (!catalog || !userCards.data) return false;
    const rarById = new Map(catalog.rarities.map((r) => [r.id, r]));
    const cardById = new Map(catalog.cards.map((c) => [c.id, c]));
    return userCards.data.some((uc) => {
      const c = cardById.get(uc.card_id);
      return Boolean(c && rarById.get(c.rarity_id)?.is_secret);
    });
  }, [profile.role, targetProfile?.has_unlocked_secret, catalog, userCards.data]);

  const items = useMemo(() => {
    if (!catalog || !userCards.data) return [];
    const base = buildCollectionItems(
      catalog,
      userCards.data,
      pendingTradeSet,
      filters.showMode,
      filters.variantFilter,
      language,
      canSeeSecret,
    );

    const q = filters.search.trim().toLowerCase();
    const srcQ = filters.sourceFilter.trim().toLowerCase();
    const minRank = filters.rankFrom ? Number(filters.rankFrom) : null;
    const maxRank = filters.rankTo ? Number(filters.rankTo) : null;

    const filtered = base.filter((item) => {
      if (q && !item.card.name.toLowerCase().includes(q) && !String(item.card.rank).includes(q) && !`#${item.card.rank}`.includes(q)) {
        return false;
      }
      if (srcQ) {
        const srcLabel = (item.card.source_label ?? "").toLowerCase();
        const pubName = (
          item.card.source_user_id ? catalog.sourceUsers?.[item.card.source_user_id] ?? "" : ""
        ).toLowerCase();
        if (!srcLabel.includes(srcQ) && !pubName.includes(srcQ)) return false;
      }
      if (minRank !== null && item.card.rank < minRank) return false;
      if (maxRank !== null && item.card.rank > maxRank) return false;
      if (filters.selectedRarities.length > 0 && !filters.selectedRarities.includes(item.rarity.id)) return false;
      if (filters.favoritesOnly && !item.hasFavorite) return false;
      if (filters.duplicatesOnly && item.copies.length < 2) return false;
      return true;
    });

    return sortCollectionItems(filtered, filters.sortBy);
  }, [catalog, userCards.data, pendingTradeSet, filters, language, canSeeSecret]);

  if (catalogQuery.error || userCards.error || !catalog) {
    return (
      <PageLoadState
        context="COLLECTION_LOAD"
        error={catalogQuery.error ?? userCards.error}
        onRetry={() => {
          void catalogQuery.refetch();
          void userCards.refetch();
        }}
      />
    );
  }

  const selectedCard = selectedCardId ? catalog.cards.find((c) => c.id === selectedCardId) ?? null : null;
  const selectedCopies = selectedCard ? (userCards.data ?? []).filter((uc) => uc.card_id === selectedCard.id) : [];

  return (
    <div className="w-full space-y-4 px-2.5 py-4 sm:space-y-5 sm:px-6 sm:py-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {!isOwn && (
            <button
              type="button"
              onClick={() => setActiveTab("collection")}
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-surface-800 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-surface-700"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {t("collection.backToMine")}
            </button>
          )}
          <h1 className="text-2xl font-black tracking-tight text-white">
            {isOwn
              ? t("collection.title")
              : t("collection.otherTitle", { name: viewedProfileQuery.data?.username ?? "..." })}
          </h1>
        </div>

        {isOwn && (
          <button
            type="button"
            onClick={() => setBulkOpen(true)}
            className="rounded-xl border border-rose-500/35 bg-rose-950/35 px-4 py-2 text-xs font-semibold text-rose-200 transition hover:bg-rose-900/45"
          >
            {t("collection.bulkDismantle")}
          </button>
        )}
      </div>

      {userStats.data && (
        <ProgressStrip stats={userStats.data} catalog={catalog} showOpenCollectionLink={false} userCards={userCards.data} />
      )}

      <CollectionFilters
        catalog={catalog}
        canSeeSecret={canSeeSecret}
        state={filters}
        onChange={(patch) => setFilters((prev) => ({ ...prev, ...patch }))}
      />

      {items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/10 bg-surface-900/50 p-10 text-center text-xs text-slate-400">
          {t("collection.empty")}
        </div>
      ) : (
        <VirtualizedCollectionGrid
          items={items}
          catalog={catalog}
          density={filters.density}
          isOwnCollection={isOwn}
          onSelect={(s) => setSelectedCardId(s.card.id)}
          onToggleFavorite={(stack) => {
            const target = stack.copies.find((c) => c.is_favorite) ?? stack.copies[0];
            if (target) {
              toggleFavorite.mutate({ userCardId: target.id, nextValue: !stack.hasFavorite });
            }
          }}
        />
      )}

      {selectedCard && (
        <CardDetailModal
          card={selectedCard}
          catalog={catalog}
          copies={selectedCopies}
          pendingTradeSet={pendingTradeSet}
          isOwnCollection={isOwn}
          currentUserId={profile.id}
          ownerUserId={targetUserId}
          isMutating={toggleFavorite.isPending || dismantleCard.isPending}
          onClose={() => setSelectedCardId(null)}
          onToggleFavorite={(copy) =>
            toggleFavorite.mutate({ userCardId: copy.id, nextValue: !copy.is_favorite })
          }
          onDismantle={(copy) => dismantleCard.mutate(copy.id)}
          onOpenOwners={(card) => setOwnersCard(card)}
        />
      )}

      {bulkOpen && (
        <BulkDismantleModal
          catalog={catalog}
          userCards={userCards.data ?? []}
          isSubmitting={bulkDismantle.isPending}
          onClose={() => setBulkOpen(false)}
          onConfirm={(opts) =>
            bulkDismantle.mutate(opts, { onSuccess: () => setBulkOpen(false) })
          }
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