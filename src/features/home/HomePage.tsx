import { useState } from "react";
import { CardDetailModal } from "@/features/collection/CardDetailModal";
import { OwnersModal } from "@/features/index/OwnersModal";
import { useCatalog } from "@/hooks/useCatalog";
import { useCollectionData } from "@/hooks/useCollectionData";
import { useHomeData } from "@/hooks/useHomeData";
import type { CardRecord, ProfileRecord } from "@/types/domain";
import { CommunitySplitPanel } from "./CommunitySplitPanel";
import { HomeCarousels } from "./HomeCarousels";
import { PackHero } from "./PackHero";
import { PackOpenerModal } from "./PackOpenerModal";
import { ProgressStrip } from "./ProgressStrip";

export function HomePage({ profile }: { profile: ProfileRecord }) {
  const catalogQuery = useCatalog();
  const {
    packStatus,
    userStats,
    userCards,
    rarePulls,
    recentTrades,
    openPacks,
  } = useHomeData(profile.id);
  const { pendingTradeSet, toggleFavorite, dismantleCard } = useCollectionData(profile.id);

  const [detailCardId, setDetailCardId] = useState<string | null>(null);
  const [ownersCard, setOwnersCard] = useState<CardRecord | null>(null);

  if (catalogQuery.isLoading || !catalogQuery.data) {
    return <p className="p-6 text-sm text-slate-400">Loading catalog...</p>;
  }

  const catalog = catalogQuery.data;
  const classicPack = catalog.packTypes.find((p) => p.slug === "classic") ?? catalog.packTypes[0];
  const detailCard = detailCardId ? catalog.cards.find((c) => c.id === detailCardId) ?? null : null;

  const handleOpen = (count: number) => {
    if (!classicPack) return;
    openPacks.mutate({ packTypeId: classicPack.id, packCount: count });
  };

  return (
    <>
      <div className="w-full space-y-6 px-6 py-5">
        {packStatus.data && (
          <PackHero
            userId={profile.id}
            status={packStatus.data}
            isOpening={openPacks.isPending}
            onOpenOne={() => handleOpen(1)}
            onOpenAll={() => handleOpen(packStatus.data.packs_stored)}
            onTimerExpired={() => void packStatus.refetch()}
          />
        )}

        {openPacks.error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2 text-xs text-rose-200">
            {openPacks.error.message}
          </div>
        )}

        {userStats.data && (
          <ProgressStrip stats={userStats.data} catalog={catalog} userCards={userCards.data} />
        )}

        <HomeCarousels
          catalog={catalog}
          userCards={userCards.data ?? []}
          onInspect={(item) => setDetailCardId(item.card.id)}
        />

        <CommunitySplitPanel
          catalog={catalog}
          rarePulls={rarePulls.data ?? []}
          recentTrades={recentTrades.data ?? []}
          currentUserId={profile.id}
        />
      </div>

      <PackOpenerModal
        catalog={catalog}
        userCards={userCards.data ?? []}
        userId={profile.id}
        onToggleFavorite={(userCardId, nextValue) =>
          toggleFavorite.mutateAsync({ userCardId, nextValue })
        }
      />

      {detailCard && (
        <CardDetailModal
          card={detailCard}
          catalog={catalog}
          copies={(userCards.data ?? []).filter((uc) => uc.card_id === detailCard.id)}
          pendingTradeSet={pendingTradeSet}
          isOwnCollection
          currentUserId={profile.id}
          isMutating={toggleFavorite.isPending || dismantleCard.isPending}
          onClose={() => setDetailCardId(null)}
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
    </>
  );
}