import type { ClaimQuestResult, MyQuestsResult } from "@/types/domain";
import { getSupabaseClient } from "./supabaseClient";

export const questService = {
  async fetchMyQuests(): Promise<MyQuestsResult> {
    const { data, error } = await getSupabaseClient().rpc("get_my_quests");
    if (error) throw new Error(error.message);
    return data as unknown as MyQuestsResult;
  },

  async claimReward(periodType: "daily" | "weekly", questKey: string): Promise<ClaimQuestResult> {
    const { data, error } = await getSupabaseClient().rpc("claim_quest_reward", {
      p_period_type: periodType,
      p_quest_key: questKey,
    });
    if (error) throw new Error(error.message);
    return data as unknown as ClaimQuestResult;
  },
};
