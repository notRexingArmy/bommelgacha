import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { collectionService } from "@/services/collectionService";

export function useCollectionData(userId: string, options?: { loadCards?: boolean }) {
  const queryClient = useQueryClient();
  const loadCards = options?.loadCards ?? true;

  const userCards = useQuery({
    queryKey: ["user-cards", userId],
    queryFn: () => collectionService.fetchUserCards(userId),
    enabled: Boolean(userId && loadCards),
    staleTime: 1000 * 60 * 5,
  });

  const userStats = useQuery({
    queryKey: ["user-stats", userId],
    queryFn: () => collectionService.fetchUserStats(userId),
    enabled: Boolean(userId && loadCards),
    staleTime: 1000 * 60 * 5,
  });

  const pendingTradeIds = useQuery({
    queryKey: ["pending-trade-card-ids", userId],
    queryFn: () => collectionService.fetchPendingTradeCardIds(userId),
    enabled: Boolean(userId && loadCards),
    staleTime: 1000 * 60,
  });

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ["user-cards", userId] });
    void queryClient.invalidateQueries({ queryKey: ["user-stats", userId] });
    void queryClient.invalidateQueries({ queryKey: ["pending-trade-card-ids", userId] });
    void queryClient.invalidateQueries({ queryKey: ["auth-profile"] });
    void queryClient.invalidateQueries({ queryKey: ["leaderboard"] });
    void queryClient.invalidateQueries({ queryKey: ["my-quests", userId] });
    void queryClient.invalidateQueries({ queryKey: ["completed-sets"] });
    void queryClient.invalidateQueries({ queryKey: ["card-set-achievers"] });
  };

  const toggleFavorite = useMutation({
    mutationFn: (vars: { userCardId: string; nextValue: boolean }) =>
      collectionService.toggleFavorite(vars.userCardId, vars.nextValue),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["user-cards"] });
    },
  });

  const dismantleCard = useMutation({
    mutationFn: (userCardId: string) =>
      collectionService.dismantleCard(userCardId, crypto.randomUUID()),
    onSuccess: invalidateAll,
  });

  const bulkDismantle = useMutation({
    mutationFn: (vars: {
      rarityIds: string[];
      keepCount: number;
      excludeFavorites: boolean;
      excludeSpecialFinishes: boolean;
    }) =>
      collectionService.bulkDismantle(
        vars.rarityIds,
        vars.keepCount,
        vars.excludeFavorites,
        vars.excludeSpecialFinishes,
        crypto.randomUUID(),
      ),
    onSuccess: invalidateAll,
  });
  

  return {
    userCards,
    userStats,
    pendingTradeIds,
    pendingTradeSet: new Set(pendingTradeIds.data ?? []),
    toggleFavorite,
    dismantleCard,
    bulkDismantle,
  };
}