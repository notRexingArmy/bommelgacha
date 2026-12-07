import type {
  BadgePercentageEntry,
  CustomBadgeRecord,
  CustomBadgeTier,
  UserBadgeProgress,
  UserBadgeRecord,
} from "@/types/domain";
import type { Json } from "@/types/databaseCoreTables";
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

  async listAllCustomBadges(): Promise<CustomBadgeRecord[]> {
    const { data, error } = await getSupabaseClient()
      .from("custom_badges")
      .select("*")
      .order("created_at", { ascending: true });
    if (error) throw error;
    return (data ?? []).map((row) => ({
      id: row.id,
      label_de: row.label_de,
      label_en: row.label_en,
      shape: row.shape,
      icon: row.icon,
      metric_type: row.metric_type as CustomBadgeRecord["metric_type"],
      tiers: Array.isArray(row.tiers) ? (row.tiers as unknown as CustomBadgeTier[]) : [],
      is_active: row.is_active,
      created_at: row.created_at,
      updated_at: row.updated_at,
    }));
  },

  async adminUpsertCustomBadge(
    badge: Omit<CustomBadgeRecord, "created_at" | "updated_at">,
    evaluateAll = true,
  ): Promise<CustomBadgeRecord> {
    const { data, error } = await getSupabaseClient().rpc("admin_upsert_custom_badge", {
      p_badge: badge as unknown as Json,
      p_evaluate_all: evaluateAll,
    });
    if (error) throw error;
    return data as unknown as CustomBadgeRecord;
  },

  async adminDeleteCustomBadge(badgeId: string, removeEarned = false): Promise<void> {
    const { error } = await getSupabaseClient().rpc("admin_delete_custom_badge", {
      p_badge_id: badgeId,
      p_remove_earned: removeEarned,
    });
    if (error) throw error;
  },
};
