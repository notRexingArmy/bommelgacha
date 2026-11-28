import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { collectionService } from "@/services/collectionService";
import { gachaService } from "@/services/gachaService";
import { usePackSessionStore } from "@/stores/packSessionStore";
import type { UserCardRecord } from "@/types/domain";

export function useHomeData(userId: string) {
  const queryClient = useQueryClient();
  const startSession = usePackSessionStore((s) => s.startSession);

  const packStatus = useQuery({
    queryKey: ["pack-status", userId],
    queryFn: () => gachaService.getPackStatus(),
    staleTime: 1000 * 30,
  });

  const userStats = useQuery({
    queryKey: ["user-stats", userId],
    queryFn: () => collectionService.fetchUserStats(userId),
    staleTime: 1000 * 30,
  });

  const userCards = useQuery({
    queryKey: ["user-cards", userId],
    queryFn: () => collectionService.fetchUserCards(userId),
    staleTime: 1000 * 30,
  });

  const rarePulls = useQuery({
    queryKey: ["rare-pulls-feed"],
    queryFn: () => gachaService.fetchRarePullsFeed(20),
    staleTime: 1000 * 20,
  });

  const recentTrades = useQuery({
    queryKey: ["recent-trades"],
    queryFn: () => gachaService.fetchRecentTrades(10),
    staleTime: 1000 * 30,
  });

  useEffect(() => {
    return gachaService.subscribeRarePulls(() => {
      void queryClient.invalidateQueries({ queryKey: ["rare-pulls-feed"] });
    });
  }, [queryClient]);

  const openPacksMutation = useMutation({
    mutationFn: async (vars: { packTypeId: string; packCount: number }) => {
      const ownedBefore = new Set(
        (queryClient.getQueryData<UserCardRecord[]>(["user-cards", userId]) ?? []).map((c) => c.card_id),
      );
      const idempotencyKey = crypto.randomUUID();
      const result = await gachaService.openPacks(vars.packTypeId, vars.packCount, idempotencyKey);
      const newCardIds = Array.from(
        new Set(result.pulls.map((p) => p.card_id).filter((id) => !ownedBefore.has(id))),
      );
      return { result, newCardIds };
    },
    onSuccess: ({ result, newCardIds }, vars) => {
      queryClient.setQueryData(["pack-status", userId], {
        packs_stored: result.packs_stored,
        pack_cap: result.pack_cap,
        last_pack_regen_at: result.last_pack_regen_at,
        next_pack_in_seconds: result.next_pack_in_seconds,
      });
      startSession(vars.packCount > 1 ? "all" : "single", vars.packCount, result.pulls, newCardIds);
      void queryClient.invalidateQueries({ queryKey: ["user-stats", userId] });
      void queryClient.invalidateQueries({ queryKey: ["user-cards", userId] });
      void queryClient.invalidateQueries({ queryKey: ["rare-pulls-feed"] });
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