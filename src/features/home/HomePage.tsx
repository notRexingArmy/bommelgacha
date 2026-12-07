import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { PageLoadState } from "@/components/common/PageLoadState";
import { CardDetailModal } from "@/features/collection/CardDetailModal";
import { OwnersModal } from "@/features/index/OwnersModal";
import { useCatalog } from "@/hooks/useCatalog";
import { useCollectionData } from "@/hooks/useCollectionData";
import { useHomeData } from "@/hooks/useHomeData";
import { useInView } from "@/hooks/useInView";
import { liveEventService } from "@/services/liveEventService";
import { getSupabaseClient } from "@/services/supabaseClient";
import type { CardRecord, ProfileRecord, RarePullEntry, UserCardRecord } from "@/types/domain";
import { ActiveEventBanner } from "./ActiveEventBanner";
import { CommunitySplitPanel } from "./CommunitySplitPanel";
import { HomeCarousels } from "./HomeCarousels";
import { PackHero } from "./PackHero";
import { PackOpenerModal } from "./PackOpenerModal";
import { ProgressStrip } from "./ProgressStrip";

export function HomePage({ profile }: { profile: ProfileRecord }) {
  const queryClient = useQueryClient();
  const catalogQuery = useCatalog();
  const [detailCardId, setDetailCardId] = useState<string | null>(null);
  const [inspectedPull, setInspectedPull] = useState<RarePullEntry | null>(null);
  const [ownersCard, setOwnersCard] = useState<CardRecord | null>(null);
  const [cardsNeeded, setCardsNeeded] = useState(() =>
    Boolean(queryClient.getQueryData(["user-cards", profile.id])),
  );
  const { ref: carouselsRef, hasEnteredView: carouselsInView } = useInView<HTMLDivElement>("120px");

  useEffect(() => {
    if ((carouselsInView || Boolean(detailCardId)) && !cardsNeeded) {
      setCardsNeeded(true);
    }
  }, [carouselsInView, detailCardId, cardsNeeded]);

  const {
    packStatus,
    userStats,
    userCards,
    rarePulls,
    recentTrades,
    openPacks,
  } = useHomeData(profile.id, cardsNeeded);
  const { pendingTradeSet, toggleFavorite, dismantleCard } = useCollectionData(profile.id, {
    loadCards: cardsNeeded,
  });

  const liveEventsQuery = useQuery({
    queryKey: ["live-events"],
    queryFn: () => liveEventService.listActiveEvents(),
    staleTime: 1000 * 30,
  });

  const [eventNowMs, setEventNowMs] = useState(() => Date.now());
  const activeLiveEvents = (liveEventsQuery.data ?? []).filter(
    (ev) => new Date(ev.ends_at).getTime() > eventNowMs,
  );

  useEffect(() => {
    if (activeLiveEvents.length === 0) return;
    const earliestEnd = Math.min(...activeLiveEvents.map((ev) => new Date(ev.ends_at).getTime()));
    const delayMs = Math.max(100, earliestEnd - Date.now() + 150);
    if (delayMs > 86_400_000) return;
    const id = window.setTimeout(() => {
      setEventNowMs(Date.now());
      void queryClient.invalidateQueries({ queryKey: ["live-events"] });
    }, delayMs);
    return () => window.clearTimeout(id);
  }, [activeLiveEvents, queryClient]);

  const packRegenMultiplier = activeLiveEvents.reduce(
    (max, ev) => Math.max(max, Number(ev.pack_regen_multiplier) || 1),
    1,
  );

  const prevMultRef = useRef(packRegenMultiplier);
  useEffect(() => {
    if (prevMultRef.current !== packRegenMultiplier) {
      prevMultRef.current = packRegenMultiplier;
      void packStatus.refetch();
    }
  }, [packRegenMultiplier, packStatus]);

  const inspectedPullCopiesQuery = useQuery({
    queryKey: ["rare-pull-owner-card", inspectedPull?.user_id ?? "", inspectedPull?.card_id ?? ""],
    queryFn: async () => {
      if (!inspectedPull) return [] as UserCardRecord[];
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from("user_cards")
        .select("*")
        .eq("user_id", inspectedPull.user_id)
        .eq("card_id", inspectedPull.card_id);
      if (error) throw error;
      return (data ?? []) as UserCardRecord[];
    },
    enabled: Boolean(inspectedPull && inspectedPull.user_id !== profile.id),
    staleTime: 1000 * 30,
  });

  if (catalogQuery.error || catalogQuery.isLoading || !catalogQuery.data) {
    return (
      <PageLoadState
        context="HOME_CATALOG"
        error={catalogQuery.error}
        onRetry={() => void catalogQuery.refetch()}
      />
    );
  }

  const catalog = catalogQuery.data;
  const classicPack = catalog.packTypes.find((p) => p.slug === "classic") ?? catalog.packTypes[0];
  const detailCard = detailCardId ? catalog.cards.find((c) => c.id === detailCardId) ?? null : null;
  const inspectedPullCard = inspectedPull
    ? catalog.cards.find((c) => c.id === inspectedPull.card_id) ?? null
    : null;
  const inspectedPullCopies = inspectedPull
    ? inspectedPull.user_id === profile.id
      ? (userCards.data ?? []).filter((uc) => uc.card_id === inspectedPull.card_id)
      : (inspectedPullCopiesQuery.data ?? [])
    : [];

  const handleOpen = (count: number) => {
    if (!classicPack) return;
    openPacks.mutate({ packTypeId: classicPack.id, packCount: count });
  };

  return (
    <>
      <div className="w-full space-y-6 px-3 py-4 sm:px-6 sm:py-5">
        <ActiveEventBanner />
        {packStatus.data && (
          <PackHero
            userId={profile.id}
            status={packStatus.data}
            packRegenMultiplier={packRegenMultiplier}
            isOpening={openPacks.isPending}
            isDebugMode={profile.role === "admin" && Boolean(profile.debug_mode_active)}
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

        <div ref={carouselsRef}>
          <HomeCarousels
            catalog={catalog}
            userCards={userCards.data ?? []}
            onInspect={(item) => setDetailCardId(item.card.id)}
          />
        </div>

        <CommunitySplitPanel
          catalog={catalog}
          rarePulls={rarePulls.data ?? []}
          recentTrades={recentTrades.data ?? []}
          currentUserId={profile.id}
          onInspectPull={(entry) => {
            setDetailCardId(null);
            setInspectedPull(entry);
          }}
        />
      </div>

      <PackOpenerModal
        catalog={catalog}
        userCards={userCards.data ?? []}
        userId={profile.id}
        packsRemaining={packStatus.data?.packs_stored ?? 0}
        isOpeningNext={openPacks.isPending}
        onOpenNextPack={() => handleOpen(1)}
        onOpenAllRemaining={() => {
          const count = packStatus.data?.packs_stored ?? 0;
          if (count > 0) handleOpen(count);
        }}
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
          ownerUserId={profile.id}
          isMutating={toggleFavorite.isPending || dismantleCard.isPending}
          onClose={() => setDetailCardId(null)}
          onToggleFavorite={(copy) =>
            toggleFavorite.mutate({ userCardId: copy.id, nextValue: !copy.is_favorite })
          }
          onDismantle={(copy) => dismantleCard.mutate(copy.id)}
          onOpenOwners={setOwnersCard}
        />
      )}

      {inspectedPull && inspectedPullCard && (
        <CardDetailModal
          card={inspectedPullCard}
          catalog={catalog}
          copies={inspectedPullCopies}
          pendingTradeSet={pendingTradeSet}
          isOwnCollection={inspectedPull.user_id === profile.id}
          currentUserId={profile.id}
          ownerUserId={inspectedPull.user_id}
          initialFinishId={inspectedPull.finish_id}
          isMutating={toggleFavorite.isPending || dismantleCard.isPending}
          onClose={() => setInspectedPull(null)}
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