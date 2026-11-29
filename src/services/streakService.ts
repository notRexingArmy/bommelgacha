import type { LoginStreakClaimResult } from "@/types/domain";
import { getSupabaseClient } from "./supabaseClient";

export const STREAK_CYCLE_REWARDS = [
  { day: 1, coins: 15, packs: 0 },
  { day: 2, coins: 20, packs: 0 },
  { day: 3, coins: 25, packs: 0 },
  { day: 4, coins: 35, packs: 0 },
  { day: 5, coins: 45, packs: 0 },
  { day: 6, coins: 60, packs: 0 },
  { day: 7, coins: 100, packs: 2 },
] as const;

export const streakService = {
  async claimDailyStreak(): Promise<LoginStreakClaimResult> {
    const { data, error } = await getSupabaseClient().rpc("claim_daily_login_streak");
    if (error) throw error;
    return data as unknown as LoginStreakClaimResult;
  },
};
