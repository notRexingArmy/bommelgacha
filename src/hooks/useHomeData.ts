import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { catalogService } from "@/services/catalogService";
import { collectionService } from "@/services/collectionService";
import { gachaService } from "@/services/gachaService";
import { usePackSessionStore } from "@/stores/packSessionStore";
import type { ProfileRecord, UserCardRecord, UserStatsRecord } from "@/types/domain";

export function useHomeData(userId: string, loadUserCards = false) {
  const queryClient = useQueryClient();
  const startSession = usePackSessionStore((s) => s.startSession);

  useEffect(() => {
    if (!userId || usePackSessionStore.getState().isOpen) return;
    void gachaService
      .flushPackAnnouncements(null)
      .then((count) => {
        if (count > 0) {
          void queryClient.invalidateQueries({ queryKey: ["rare-pulls-feed"] });
        }
      })
      .catch(() => {});
    void gachaService
      .getPendingPackChoices()
      .then((choices) => {
        if (choices.length > 0 && !usePackSessionStore.getState().isOpen) {
          startSession("single", 1, [], [], [], null, choices);
        }
      })
      .catch(() => {});
  }, [userId, queryClient, startSession]);

  const packStatus = useQuery({
    queryKey: ["pack-status", userId],
    queryFn: () => gachaService.getPackStatus(),
    staleTime: 1000 * 60,
  });

  const userStats = useQuery({
    queryKey: ["user-stats", userId],
    queryFn: () => collectionService.fetchUserStats(userId),
    staleTime: 1000 * 60,
  });

  const userCards = useQuery({
    queryKey: ["user-cards", userId],
    queryFn: () => collectionService.fetchUserCards(userId),
    enabled: Boolean(userId && loadUserCards),
    staleTime: 1000 * 60 * 5,
  });

  const rarePulls = useQuery({
    queryKey: ["rare-pulls-feed"],
    queryFn: () => gachaService.fetchRarePullsFeed(20),
    staleTime: 1000 * 45,
  });

  const recentTrades = useQuery({
    queryKey: ["recent-trades", userId],
    queryFn: () => gachaService.fetchRecentTrades(userId, 10),
    staleTime: 1000 * 60,
  });

  const openPacksMutation = useMutation({
    mutationFn: async (vars: { packTypeId: string; packCount: number }) => {
      const cachedExisting = queryClient.getQueryData<UserCardRecord[]>(["user-cards", userId]);
      const existingCopies =
        cachedExisting ??
        (await queryClient.ensureQueryData<UserCardRecord[]>({
          queryKey: ["user-cards", userId],
          queryFn: () => collectionService.fetchUserCards(userId),
          staleTime: 1000 * 60 * 5,
        }));
      const ownedBefore = new Set(existingCopies.map((c) => c.card_id));
      const ownedVariantsBefore = new Set(existingCopies.map((c) => `${c.card_id}:${c.finish_id}`));
      const idempotencyKey = crypto.randomUUID();
      const result = await gachaService.openPacks(vars.packTypeId, vars.packCount, idempotencyKey);

      const cachedCatalog = queryClient.getQueryData<{
        cards: Array<{ id: string }>;
        rarities: Array<{ id: string }>;
      }>(["catalog"]);
      const knownCardIds = new Set(cachedCatalog?.cards.map((c) => c.id) ?? []);
      const knownRarityIds = new Set(cachedCatalog?.rarities.map((r) => r.id) ?? []);
      const needsCatalogRefresh =
        !cachedCatalog ||
        result.pulls.some(
          (p) => p.is_first_discovery || !knownCardIds.has(p.card_id) || !knownRarityIds.has(p.rarity_id),
        );

      if (needsCatalogRefresh) {
        catalogService.clearCache();
        await queryClient.fetchQuery({
          queryKey: ["catalog"],
          queryFn: () => catalogService.fetchCatalog(),
        });
      }

      const newCardIds = Array.from(
        new Set(result.pulls.map((p) => p.card_id).filter((id) => !ownedBefore.has(id))),
      );
      const newVariantKeys = Array.from(
        new Set(
          result.pulls
            .map((p) => `${p.card_id}:${p.finish_id}`)
            .filter((k) => !ownedVariantsBefore.has(k)),
        ),
      );
      return { result, newCardIds, newVariantKeys };
    },
    onSuccess: ({ result, newCardIds, newVariantKeys }, vars) => {
      queryClient.setQueryData(["pack-status", userId], {
        packs_stored: result.packs_stored,
        pack_cap: result.pack_cap,
        last_pack_regen_at: result.last_pack_regen_at,
        next_pack_in_seconds: result.next_pack_in_seconds,
      });

      if (result.stats) {
        queryClient.setQueryData<UserStatsRecord>(["user-stats", userId], result.stats);
      } else {
        void queryClient.invalidateQueries({ queryKey: ["user-stats", userId] });
      }

      queryClient.setQueryData<ProfileRecord | null>(["auth-profile"], (prev) =>
        prev
          ? {
              ...prev,
              packs_stored: result.packs_stored,
              last_pack_regen_at: result.last_pack_regen_at,
              bommel_coins: result.new_bommel_coins ?? prev.bommel_coins,
            }
          : prev,
      );

      const addedCards: UserCardRecord[] = result.pulls
        .filter((p) => !p.auto_dismantled)
        .map((p) => ({
          id: p.user_card_id,
          user_id: userId,
          card_id: p.card_id,
          finish_id: p.finish_id,
          mint_number: p.mint_number,
          rank_when_obtained: p.rank_when_obtained ?? null,
          original_owner_id: userId,
          origin: "pack",
          is_traded: false,
          is_favorite: false,
          is_locked: false,
          is_mint_hidden: false,
          obtained_at: p.obtained_at,
        }));

      const cachedCards = queryClient.getQueryData<UserCardRecord[]>(["user-cards", userId]);
      if (cachedCards) {
        const existingIds = new Set(cachedCards.map((c) => c.id));
        const uniqueNew = addedCards.filter((c) => !existingIds.has(c.id));
        if (uniqueNew.length > 0) {
          queryClient.setQueryData<UserCardRecord[]>(
            ["user-cards", userId],
            [...uniqueNew.reverse(), ...cachedCards],
          );
        }
      } else {
        void queryClient.invalidateQueries({ queryKey: ["user-cards", userId], refetchType: "none" });
      }

      startSession(
        vars.packCount > 1 ? "all" : "single",
        vars.packCount,
        result.pulls,
        newCardIds,
        newVariantKeys,
        result.pending_announcement_id ?? null,
        result.pending_choices ?? [],
      );

      if (result.pulls.some((p) => p.is_first_discovery)) {
        catalogService.clearCache();
        void queryClient.invalidateQueries({ queryKey: ["catalog"] });
      }

      void queryClient.invalidateQueries({ queryKey: ["user-badges", userId], refetchType: "none" });
      void queryClient.invalidateQueries({ queryKey: ["user-badge-progress", userId], refetchType: "none" });
      void queryClient.invalidateQueries({ queryKey: ["my-quests", userId] });
    },
  });

  return {
    packStatus,
    userStats,
    userCards,
    rarePulls,
    recentTrades,
    openPacks: openPacksMutation,
  };
}
