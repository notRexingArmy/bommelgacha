import type {
  BadgePercentageEntry,
  UserBadgeProgress,
  UserBadgeRecord,
} from "@/types/domain";
import { getSupabaseClient } from "./supabaseClient";

export const badgeService = {
  async fetchUserBadges(userId: string): Promise<UserBadgeRecord[]> {
    const { data, error } = await getSupabaseClient()
      .from("user_badges")
      .select("*")
      .eq("user_id", userId)
      .order("earned_at", { ascending: true });
    if (error) throw error;
    return data;
  },

  async fetchBadgePercentages(): Promise<BadgePercentageEntry[]> {
    const { data, error } = await getSupabaseClient().rpc("get_badge_percentages");
    if (error) throw error;
    return data ?? [];
  },

  async fetchUserBadgeProgress(userId: string): Promise<UserBadgeProgress | null> {
    const { data, error } = await getSupabaseClient().rpc("get_user_badge_progress", {
      p_user_id: userId,
    });
    if (error) throw error;
    return (data as unknown as UserBadgeProgress) ?? null;
  },

  async setPinnedBadge(familyId: string | null): Promise<void> {
    const { error } = await getSupabaseClient().rpc("set_pinned_badge", {
      p_family: familyId,
    });
    if (error) throw error;
  },

  async adminSetUserBadge(targetUserId: string, badgeKey: string, grant: boolean): Promise<void> {
    const { error } = await getSupabaseClient().rpc("admin_set_user_badge", {
      p_target_user_id: targetUserId,
      p_badge_key: badgeKey,
      p_grant: grant,
    });
    if (error) throw error;
  },
};
