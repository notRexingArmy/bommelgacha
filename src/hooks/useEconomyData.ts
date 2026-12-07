import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { collectionService } from "@/services/collectionService";
import { gachaService } from "@/services/gachaService";
import { shopService } from "@/services/shopService";

export function useEconomyData(userId: string) {
  const queryClient = useQueryClient();

  const packStatus = useQuery({
    queryKey: ["pack-status", userId],
    queryFn: () => gachaService.getPackStatus(),
    staleTime: 1000 * 20,
  });

  const leaderboard = useQuery({
    queryKey: ["leaderboard"],
    queryFn: () => collectionService.fetchLeaderboard(),
    staleTime: 1000 * 30,
  });

  const shopCosmetics = useQuery({
    queryKey: ["shop-cosmetics"],
    queryFn: () => shopService.fetchShopCosmetics(),
    staleTime: 1000 * 60 * 5,
  });

  const buyPack = useMutation({
    mutationFn: (packTypeId: string) => shopService.buyPack(packTypeId, crypto.randomUUID()),
    onSuccess: (result) => {
      queryClient.setQueryData(["pack-status", userId], {
        packs_stored: result.packs_stored,
        pack_cap: result.pack_cap,
        last_pack_regen_at: result.last_pack_regen_at,
        next_pack_in_seconds: result.next_pack_in_seconds,
      });
      void queryClient.invalidateQueries({ queryKey: ["auth-profile"] });
    },
  });

  const redeemCode = useMutation({
    mutationFn: (code: string) => shopService.redeemCode(code, crypto.randomUUID()),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["auth-profile"] });
      void queryClient.invalidateQueries({ queryKey: ["pack-status", userId] });
      void queryClient.invalidateQueries({ queryKey: ["user-cards", userId] });
      void queryClient.invalidateQueries({ queryKey: ["user-stats", userId] });
      void queryClient.invalidateQueries({ queryKey: ["my-quests", userId] });
    },
  });

  return { packStatus, leaderboard, shopCosmetics, buyPack, redeemCode };
}