import type { BlockedUserEntry, CollectionLayout, DismantleResult, ProfileRecord } from "@/types/domain";
import { getSupabaseClient } from "./supabaseClient";

export const settingsService = {
  async saveSettings(input: {
    username: string;
    bio: string;
    announce_rare_pulls: boolean;
    accepting_trades: boolean;
    sound_enabled: boolean;
    sound_volume: number;
    default_collection_layout: CollectionLayout;
  }): Promise<ProfileRecord> {
    const { data, error } = await getSupabaseClient().rpc("update_my_settings", {
      p_username: input.username,
      p_bio: input.bio,
      p_announce_rare_pulls: input.announce_rare_pulls,
      p_accepting_trades: input.accepting_trades,
      p_sound_enabled: input.sound_enabled,
      p_sound_volume: input.sound_volume,
      p_default_collection_layout: input.default_collection_layout,
    });
    if (error) throw error;
    return data as unknown as ProfileRecord;
  },

  async saveProfileCustomization(input: {
    theme_color: string | null;
    name_color: string | null;
    name_gradient_to: string | null;
    name_glow: boolean;
    banner_mode: "default" | "gradient" | "card";
    banner_card_id: string | null;
    banner_gradient_from: string | null;
    banner_gradient_to: string | null;
    banner_position_y: number;
    banner_zoom: number;
    profile_section_order?: string[];
  }): Promise<ProfileRecord> {
    const { data, error } = await getSupabaseClient().rpc("update_my_profile_customization", {
      p_theme_color: input.theme_color,
      p_name_color: input.name_color,
      p_name_gradient_to: input.name_gradient_to,
      p_name_glow: input.name_glow,
      p_banner_mode: input.banner_mode,
      p_banner_card_id: input.banner_card_id,
      p_banner_gradient_from: input.banner_gradient_from,
      p_banner_gradient_to: input.banner_gradient_to,
      p_banner_position_y: input.banner_position_y,
      p_banner_zoom: input.banner_zoom,
      p_section_order: input.profile_section_order,
    });
    if (error) throw new Error(error.message);
    return data as unknown as ProfileRecord;
  },

  async listBlocked(userId: string): Promise<BlockedUserEntry[]> {
    const supabase = getSupabaseClient();
    const { data: rows, error } = await supabase
      .from("user_blocks")
      .select("*")
      .eq("blocker_id", userId)
      .order("created_at", { ascending: false });
    if (error) throw error;
    if (!rows.length) return [];
    const ids = rows.map((r) => r.blocked_id);
    const { data: profiles, error: pErr } = await supabase.from("profiles").select("*").in("id", ids);
    if (pErr) throw pErr;
    const map = new Map(profiles.map((p) => [p.id, p]));
    return rows
      .map((r) => {
        const prof = map.get(r.blocked_id);
        return prof ? { block_id: r.id, blocked_profile: prof, created_at: r.created_at } : null;
      })
      .filter((x): x is BlockedUserEntry => Boolean(x));
  },

  async isBlockedBetween(userA: string, userB: string): Promise<boolean> {
    if (userA === userB) return false;
    const { data, error } = await getSupabaseClient()
      .from("user_blocks")
      .select("id")
      .or(`and(blocker_id.eq.${userA},blocked_id.eq.${userB}),and(blocker_id.eq.${userB},blocked_id.eq.${userA})`)
      .limit(1);
    if (error) return false;
    return (data?.length ?? 0) > 0;
  },

  async getBlockStatus(
    currentUserId: string,
    targetUserId: string,
  ): Promise<{ blockedByMe: boolean; blockedByThem: boolean }> {
    if (currentUserId === targetUserId) return { blockedByMe: false, blockedByThem: false };
    const { data, error } = await getSupabaseClient()
      .from("user_blocks")
      .select("blocker_id, blocked_id")
      .or(
        `and(blocker_id.eq.${currentUserId},blocked_id.eq.${targetUserId}),and(blocker_id.eq.${targetUserId},blocked_id.eq.${currentUserId})`,
      );
    if (error || !data) return { blockedByMe: false, blockedByThem: false };
    return {
      blockedByMe: data.some((r) => r.blocker_id === currentUserId && r.blocked_id === targetUserId),
      blockedByThem: data.some((r) => r.blocker_id === targetUserId && r.blocked_id === currentUserId),
    };
  },

  async blockUser(blockerId: string, blockedId: string): Promise<void> {
    const { error } = await getSupabaseClient()
      .from("user_blocks")
      .insert({ blocker_id: blockerId, blocked_id: blockedId });
    if (error) throw error;
  },

  async unblockById(blockId: string): Promise<void> {
    const { error } = await getSupabaseClient().from("user_blocks").delete().eq("id", blockId);
    if (error) throw error;
  },

  async unblockByTarget(blockerId: string, blockedId: string): Promise<void> {
    const { error } = await getSupabaseClient()
      .from("user_blocks")
      .delete()
      .eq("blocker_id", blockerId)
      .eq("blocked_id", blockedId);
    if (error) throw error;
  },

  async refreshDiscordAvatar(_userId: string): Promise<void> {
    const supabase = getSupabaseClient();
    const { data: userData } = await supabase.auth.getUser();
    const avatarUrl = (userData.user?.user_metadata?.avatar_url as string | undefined) ?? null;
    if (avatarUrl) {
      const { error } = await supabase.rpc("refresh_my_avatar", { p_avatar_url: avatarUrl });
      if (error) throw error;
    }
  },

  async deleteAccount(confirmUsername: string): Promise<void> {
    const supabase = getSupabaseClient();
    const { error } = await supabase.rpc("delete_my_account", { p_confirm_username: confirmUsername });
    if (error) throw error;
    await supabase.auth.signOut();
  },

  async saveAutoDismantleSettings(input: {
    enabled: boolean;
    keepCount: number;
    maxRaritySort: number;
  }): Promise<ProfileRecord> {
    const { data, error } = await getSupabaseClient().rpc("update_auto_dismantle_settings", {
      p_enabled: input.enabled,
      p_keep_count: input.keepCount,
      p_max_rarity_sort: input.maxRaritySort,
    });
    if (error) throw new Error(error.message);
    return data as unknown as ProfileRecord;
  },

  async runAutoDismantleNow(idempotencyKey: string): Promise<DismantleResult> {
    const { data, error } = await getSupabaseClient().rpc("run_auto_dismantle_now", {
      p_idempotency_key: idempotencyKey,
    });
    if (error) throw new Error(error.message);
    return data as unknown as DismantleResult;
  },
};