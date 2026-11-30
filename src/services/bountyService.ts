import type { BountyRecord } from "@/types/domain";
import { getSupabaseClient } from "./supabaseClient";

export const bountyService = {
  async listBounties(): Promise<BountyRecord[]> {
    const { data, error } = await getSupabaseClient().rpc("list_bounties");
    if (error) throw new Error(error.message);
    return (Array.isArray(data) ? data : []) as unknown as BountyRecord[];
  },

  async createBounty(input: {
    wantedCardId: string;
    wantedFinishId: string | null;
    rewardCoins: number;
    offeredUserCardIds: string[];
    note: string | null;
    idempotencyKey: string;
  }): Promise<{ bounty_id: string; new_balance: number }> {
    const { data, error } = await getSupabaseClient().rpc("create_bounty", {
      p_wanted_card_id: input.wantedCardId,
      p_wanted_finish_id: input.wantedFinishId,
      p_reward_coins: input.rewardCoins,
      p_offered_user_card_ids: input.offeredUserCardIds,
      p_note: input.note,
      p_idempotency_key: input.idempotencyKey,
    });
    if (error) throw new Error(error.message);
    return data as unknown as { bounty_id: string; new_balance: number };
  },

  async cancelBounty(bountyId: string): Promise<{ refunded_coins: number; new_balance: number }> {
    const { data, error } = await getSupabaseClient().rpc("cancel_bounty", {
      p_bounty_id: bountyId,
    });
    if (error) throw new Error(error.message);
    return data as unknown as { refunded_coins: number; new_balance: number };
  },

  async fulfillBounty(input: {
    bountyId: string;
    userCardId: string;
    idempotencyKey: string;
  }): Promise<{ bounty_id: string; coins_received: number; cards_received: number; new_balance: number }> {
    const { data, error } = await getSupabaseClient().rpc("fulfill_bounty", {
      p_bounty_id: input.bountyId,
      p_user_card_id: input.userCardId,
      p_idempotency_key: input.idempotencyKey,
    });
    if (error) throw new Error(error.message);
    return data as unknown as {
      bounty_id: string;
      coins_received: number;
      cards_received: number;
      new_balance: number;
    };
  },
};
