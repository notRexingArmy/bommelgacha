import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { tradeService } from "@/services/tradeService";

export function useTradeData(userId: string) {
  const queryClient = useQueryClient();

  const trades = useQuery({
    queryKey: ["my-trades", userId],
    queryFn: () => tradeService.listMyTrades(userId),
    staleTime: 1000 * 15,
  });

  const players = useQuery({
    queryKey: ["trade-players", userId],
    queryFn: () => tradeService.listApprovedPlayers(userId),
    staleTime: 1000 * 60,
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["auth-profile"] });
    void queryClient.invalidateQueries({ queryKey: ["my-trades", userId] });
    void queryClient.invalidateQueries({ queryKey: ["pending-trade-card-ids", userId] });
    void queryClient.invalidateQueries({ queryKey: ["user-cards"] });
    void queryClient.invalidateQueries({ queryKey: ["user-stats"] });
    void queryClient.invalidateQueries({ queryKey: ["recent-trades"] });
    void queryClient.invalidateQueries({ queryKey: ["leaderboard"] });
    void queryClient.invalidateQueries({ queryKey: ["notifications", userId] });
  };

  const createTrade = useMutation({
    mutationFn: (vars: {
      receiverId: string;
      senderCardIds: string[];
      receiverCardIds: string[];
      parentTradeId: string | null;
      senderCoins?: number;
      receiverCoins?: number;
    }) =>
      tradeService.createTrade(
        vars.receiverId,
        vars.senderCardIds,
        vars.receiverCardIds,
        vars.parentTradeId,
        crypto.randomUUID(),
        vars.senderCoins ?? 0,
        vars.receiverCoins ?? 0,
      ),
    onSuccess: invalidate,
  });

  const acceptTrade = useMutation({
    mutationFn: (vars: { tradeId: string }) =>
      tradeService.acceptTrade(vars.tradeId, crypto.randomUUID()),
    onSuccess: invalidate,
  });

  const declineTrade = useMutation({
    mutationFn: (vars: { tradeId: string; reason: string | null }) =>
      tradeService.declineTrade(vars.tradeId, vars.reason, crypto.randomUUID()),
    onSuccess: invalidate,
  });

  const cancelTrade = useMutation({
    mutationFn: (tradeId: string) => tradeService.cancelTrade(tradeId, crypto.randomUUID()),
    onSuccess: invalidate,
  });

  return { trades, players, createTrade, acceptTrade, declineTrade, cancelTrade };
}