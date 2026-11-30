import { getSupabaseClient } from "./supabaseClient";
import type { FuseCardsResult } from "@/types/domain";

export const fusionService = {
  async fuseCards(userCardIds: string[], idempotencyKey: string): Promise<FuseCardsResult> {
    const { data, error } = await getSupabaseClient().rpc("fuse_cards", {
      p_user_card_ids: userCardIds,
      p_idempotency_key: idempotencyKey,
    });
    if (error) throw new Error(error.message);
    return data as unknown as FuseCardsResult;
  },
};
