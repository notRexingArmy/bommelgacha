import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { tradeService } from "@/services/tradeService";

function createSafeUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0"));
  return `${hex.slice(0, 4).join("")}-${hex.slice(4, 6).join("")}-${hex.slice(6, 8).join("")}-${hex.slice(8, 10).join("")}-${hex.slice(10, 16).join("")}`;
}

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
    void queryClient.invalidateQueries({ queryKey: ["trade-players", userId] });
    void queryClient.invalidateQueries({ queryKey: ["pending-trade-card-ids", userId] });
    void queryClient.invalidateQueries({ queryKey: ["user-cards"] });
    void queryClient.invalidateQueries({ queryKey: ["user-stats"] });
    void queryClient.invalidateQueries({ queryKey: ["recent-trades"] });
    void queryClient.invalidateQueries({ queryKey: ["leaderboard"] });
    void queryClient.invalidateQueries({ queryKey: ["notifications", userId] });
    void queryClient.invalidateQueries({ queryKey: ["my-quests", userId] });
    void queryClient.invalidateQueries({ queryKey: ["completed-sets"] });
    void queryClient.invalidateQueries({ queryKey: ["card-set-achievers"] });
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
        createSafeUuid(),
        vars.senderCoins ?? 0,
        vars.receiverCoins ?? 0,
      ),
    onSuccess: invalidate,
  });

  const acceptTrade = useMutation({
    mutationFn: (vars: { tradeId: string }) =>
      tradeService.acceptTrade(vars.tradeId, createSafeUuid()),
    onSuccess: invalidate,
  });

  const declineTrade = useMutation({
    mutationFn: (vars: { tradeId: string; reason: string | null }) =>
      tradeService.declineTrade(vars.tradeId, vars.reason, createSafeUuid()),
    onSuccess: invalidate,
  });

  const cancelTrade = useMutation({
    mutationFn: (tradeId: string) => tradeService.cancelTrade(tradeId, createSafeUuid()),
    onSuccess: invalidate,
  });

  return { trades, players, createTrade, acceptTrade, declineTrade, cancelTrade };
}