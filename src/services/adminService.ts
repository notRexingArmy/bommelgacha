import type { Json } from "@/types/database";
import type {
  AdminAuditLogRecord,
  BugReportRecord,
  CardBatchRecord,
  EconomyDashboardData,
  FinishVariantRecord,
  ProfileRecord,
  RarityRecord,
  RedeemCodeRecord,
  TradeDetail,
  TradeRevertResult,
} from "@/types/domain";
import { storageService } from "./storageService";
import { getSupabaseClient } from "./supabaseClient";

function extractDeletedImagePaths(data: unknown): string[] {
  if (!data || typeof data !== "object" || Array.isArray(data)) return [];
  const raw = (data as Record<string, unknown>).deleted_image_paths;
  if (!Array.isArray(raw)) return [];
  return raw.filter((v): v is string => typeof v === "string" && v.trim().length > 0);
}

export const adminService = {
  async listPendingApprovals(): Promise<ProfileRecord[]> {
    const { data, error } = await getSupabaseClient()
      .from("profiles")
      .select("*")
      .eq("status", "pending")
      .order("created_at", { ascending: true });
    if (error) throw error;
    return data;
  },

  async setUserApproval(userId: string, status: "approved" | "rejected"): Promise<void> {
    const { error } = await getSupabaseClient().rpc("admin_approve_user", {
      p_target_user_id: userId,
      p_status: status,
    });
    if (error) throw error;
  },

  async listAllUsers(): Promise<ProfileRecord[]> {
    const { data, error } = await getSupabaseClient()
      .from("profiles")
      .select("*")
      .eq("status", "approved")
      .order("username", { ascending: true });
    if (error) throw error;
    return data;
  },

  async getSystemConfig(): Promise<{ pack_cap: number; pack_regen_seconds: number }> {
    const { data, error } = await getSupabaseClient()
      .from("system_config")
      .select("pack_cap, pack_regen_seconds")
      .eq("id", 1)
      .single();
    if (error) throw error;
    return data;
  },

  async upsertRarity(r: Omit<RarityRecord, "id" | "created_at" | "updated_at"> & { id?: string }): Promise<void> {
    const { error } = await getSupabaseClient().rpc("admin_upsert_rarity", {
      p_id: r.id ?? null,
      p_slug: r.slug,
      p_name_de: r.name_de,
      p_name_en: r.name_en,
      p_sort_order: r.sort_order,
      p_drop_rate: r.drop_rate,
      p_use_individual_weights: r.use_individual_card_weights,
      p_base_dismantle_coins: r.base_dismantle_coins,
      p_base_point_value: r.base_point_value,
      p_triggers_announcement: r.triggers_announcement,
      p_triggers_custom_reveal: r.triggers_custom_reveal,
      p_allow_per_card_border_color: r.allow_per_card_border_color,
      p_border_effect_type: r.border_effect_type,
      p_style_config: r.style_config as Json,
      p_is_active: r.is_active,
      p_is_secret: Boolean(r.is_secret),
      p_choice_enabled: Boolean(r.choice_enabled),
      p_choice_chance: Number.isFinite(Number(r.choice_chance)) ? Number(r.choice_chance) : 0,
    });
    if (error) throw error;
  },

  async upsertFinish(f: Omit<FinishVariantRecord, "id" | "created_at" | "updated_at"> & { id?: string }): Promise<void> {
    const { error } = await getSupabaseClient().rpc("admin_upsert_finish", {
      p_id: f.id ?? null,
      p_slug: f.slug,
      p_name_de: f.name_de,
      p_name_en: f.name_en,
      p_tier_order: f.tier_order,
      p_upgrade_chance: f.upgrade_chance,
      p_point_multiplier: f.point_multiplier,
      p_dismantle_multiplier: f.dismantle_multiplier,
      p_badge_label_de: f.badge_label_de,
      p_badge_label_en: f.badge_label_en,
      p_badge_icon_url: f.badge_icon_url,
      p_effect_type: f.effect_type,
      p_style_config: f.style_config as Json,
      p_show_in_stats: f.show_in_stats,
      p_is_active: f.is_active,
    });
    if (error) throw error;
  },

  async upsertCard(input: {
    id: string | null;
    name: string;
    rarity_id: string;
    rank: number | null;
    source_label: string | null;
    description: string | null;
    image_path: string;
    image_hash: string;
    custom_drop_weight: number | null;
    custom_drop_rate: number | null;
    custom_dismantle_coins: number | null;
    custom_point_value: number | null;
    custom_border_color: string | null;
    is_hidden: boolean;
    image_dhash?: string | null;
    custom_style?: Record<string, string> | null;
    source_user_id?: string | null;
  }): Promise<void> {
    const { error } = await getSupabaseClient().rpc("admin_upsert_card", {
      p_id: input.id,
      p_name: input.name,
      p_rarity_id: input.rarity_id,
      p_rank: input.rank,
      p_source_label: input.source_label,
      p_description: input.description,
      p_image_path: input.image_path,
      p_image_hash: input.image_hash,
      p_custom_drop_weight: input.custom_drop_weight,
      p_custom_drop_rate: input.custom_drop_rate,
      p_custom_dismantle_coins: input.custom_dismantle_coins,
      p_custom_point_value: input.custom_point_value,
      p_custom_border_color: input.custom_border_color,
      p_is_hidden: input.is_hidden,
      p_image_dhash: input.image_dhash ?? null,
      p_custom_style: (input.custom_style ?? null) as Json,
      p_source_user_id: input.source_user_id ?? null,
    });
    if (error) throw error;
  },

  async publishBulkBatch(
    label: string,
    cards: Array<{
      name: string;
      rarity_id: string;
      source_label: string;
      source_user_id?: string | null;
      description: string;
      image_path: string;
      image_hash: string;
      image_dhash?: string;
      custom_border_color: string;
    }>,
  ): Promise<void> {
    const { error } = await getSupabaseClient().rpc("admin_publish_bulk_batch", {
      p_label: label,
      p_cards: cards as unknown as Json,
    });
    if (error) throw error;
  },

  async listBatches(): Promise<CardBatchRecord[]> {
    const { data, error } = await getSupabaseClient()
      .from("card_batches")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) throw error;
    return data;
  },

  async rollbackBatch(batchId: string, reason: string): Promise<void> {
    const { data, error } = await getSupabaseClient().rpc("admin_rollback_batch", {
      p_batch_id: batchId,
      p_reason: reason,
    });
    if (error) throw error;
    const paths = extractDeletedImagePaths(data);
    if (paths.length > 0) {
      await storageService.deleteCardImages(paths).catch(() => {});
    }
  },

  async deleteCard(cardId: string, reason: string): Promise<void> {
    const { data, error } = await getSupabaseClient().rpc("admin_delete_card", {
      p_card_id: cardId,
      p_reason: reason,
    });
    if (error) throw error;
    const paths = extractDeletedImagePaths(data);
    if (paths.length > 0) {
      await storageService.deleteCardImages(paths).catch(() => {});
    }
  },

  async moderateUser(userId: string, action: string, payload: Record<string, unknown>): Promise<void> {
    const { error } = await getSupabaseClient().rpc("admin_moderate_user", {
      p_target_user_id: userId,
      p_action: action,
      p_payload: payload as Json,
    });
    if (error) throw error;
  },

  async setUserRole(userId: string, role: "user" | "helper"): Promise<void> {
    const { error } = await getSupabaseClient().rpc("admin_set_user_role", {
      p_target_user_id: userId,
      p_role: role,
    });
    if (error) throw error;
  },

  async rebalanceCardRanks(): Promise<number> {
    const { data, error } = await getSupabaseClient().rpc("admin_rebalance_card_ranks");
    if (error) throw error;
    return data ?? 0;
  },

  async listGlobalTrades(): Promise<TradeDetail[]> {
    const supabase = getSupabaseClient();
    const { data: trades, error } = await supabase
      .from("trades")
      .select("*")
      .order("updated_at", { ascending: false })
      .limit(25);
    if (error) throw error;
    if (!trades.length) return [];

    const userIds = Array.from(new Set(trades.flatMap((t) => [t.sender_id, t.receiver_id])));
    const [profilesRes, itemsRes] = await Promise.all([
      supabase.from("profiles").select("id, username, name_color").in("id", userIds),
      supabase.from("trade_items").select("*").in("trade_id", trades.map((t) => t.id)),
    ]);
    const pMap = new Map((profilesRes.data ?? []).map((p) => [p.id, p]));
    const itemsMap = new Map<string, TradeDetail["items"]>();
    for (const item of itemsRes.data ?? []) {
      const arr = itemsMap.get(item.trade_id) ?? [];
      arr.push(item);
      itemsMap.set(item.trade_id, arr);
    }

    return trades.map((t) => ({
      ...t,
      sender_username: pMap.get(t.sender_id)?.username ?? "Player",
      sender_name_color: pMap.get(t.sender_id)?.name_color ?? null,
      receiver_username: pMap.get(t.receiver_id)?.username ?? "Player",
      receiver_name_color: pMap.get(t.receiver_id)?.name_color ?? null,
      items: itemsMap.get(t.id) ?? [],
    }));
  },

  async revertTrade(tradeId: string, reason: string, forcePartial = false): Promise<TradeRevertResult> {
    const { data, error } = await getSupabaseClient().rpc("admin_revert_trade", {
      p_trade_id: tradeId,
      p_reason: reason,
      p_force_partial: forcePartial,
    });
    if (error) throw error;
    return data as unknown as TradeRevertResult;
  },

  async listAuditLogs(): Promise<AdminAuditLogRecord[]> {
    const { data, error } = await getSupabaseClient()
      .from("admin_audit_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(25);
    if (error) throw error;
    return data.map((row) => ({ ...row, details: (row.details ?? {}) as Record<string, unknown> }));
  },

  async listRedeemCodes(): Promise<RedeemCodeRecord[]> {
    const { data, error } = await getSupabaseClient()
      .from("redeem_codes")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) throw error;
    return data;
  },

  async upsertRedeemCode(input: {
    id?: string;
    code: string;
    reward_coins: number;
    reward_packs: number;
    max_uses: number | null;
    expires_at: string | null;
    is_active: boolean;
  }): Promise<void> {
    const { error } = await getSupabaseClient().rpc("admin_upsert_redeem_code", {
      p_id: input.id ?? null,
      p_code: input.code,
      p_reward_coins: input.reward_coins,
      p_reward_packs: input.reward_packs,
      p_max_uses: input.max_uses,
      p_expires_at: input.expires_at,
      p_is_active: input.is_active,
    });
    if (error) throw error;
  },

  async listAllBugReports(): Promise<BugReportRecord[]> {
    const { data, error } = await getSupabaseClient()
      .from("bug_reports")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) throw error;
    return data;
  },

  async updateBugReport(
    reportId: string,
    status: "open" | "in_progress" | "resolved" | "closed" | "declined",
    adminNote: string | null,
  ): Promise<void> {
    const { error } = await getSupabaseClient().rpc("admin_update_bug_report", {
      p_report_id: reportId,
      p_status: status,
      p_admin_note: adminNote,
    });
    if (error) throw error;
  },

  async listAllFeatureRequests() {
    const { data, error } = await getSupabaseClient()
      .from("feature_requests")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) throw error;
    return data;
  },

  async updateFeatureRequest(
    requestId: string,
    status: "open" | "planned" | "in_progress" | "done" | "declined",
    adminNote: string | null,
  ): Promise<void> {
    const { error } = await getSupabaseClient().rpc("admin_update_feature_request", {
      p_request_id: requestId,
      p_status: status,
      p_admin_note: adminNote,
    });
    if (error) throw error;
  },

  async deleteRedeemCode(codeId: string): Promise<void> {
    const { error } = await getSupabaseClient().rpc("admin_delete_redeem_code", {
      p_code_id: codeId,
    });
    if (error) throw error;
  },

  async enterDebugMode(unlimitedPacks: boolean, unlimitedCoins = false, unlockAllShop = false): Promise<void> {
    const { error } = await getSupabaseClient().rpc("admin_enter_debug_mode", {
      p_unlimited_packs: unlimitedPacks,
      p_unlimited_coins: unlimitedCoins,
      p_unlock_all_shop: unlockAllShop,
    });
    if (error) throw error;
  },

  async updatePackShopConfig(input: {
    packTypeId: string;
    dailyPurchaseLimit: number;
    purchaseCooldownHours: number;
    coinPrice: number;
  }): Promise<void> {
    const { error } = await getSupabaseClient().rpc("admin_update_pack_shop_config", {
      p_pack_type_id: input.packTypeId,
      p_daily_purchase_limit: input.dailyPurchaseLimit,
      p_purchase_cooldown_hours: input.purchaseCooldownHours,
      p_coin_price: input.coinPrice,
    });
    if (error) throw error;
  },

  async exitDebugMode(keepChanges: boolean): Promise<void> {
    const { error } = await getSupabaseClient().rpc("admin_exit_debug_mode", {
      p_keep_changes: keepChanges,
    });
    if (error) throw error;
  },

  async setDebugLocalEvent(event: Record<string, unknown> | null): Promise<void> {
    const { error } = await getSupabaseClient().rpc("admin_set_debug_local_event", {
      p_event: (event as Json) ?? null,
    });
    if (error) throw error;
  },

  async getDebugStartedAt(userId: string): Promise<string | null> {
    const { data, error } = await getSupabaseClient()
      .from("admin_debug_states")
      .select("started_at")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) return null;
    return data?.started_at ?? null;
  },

  async bulkUpdateCardSources(input: {
    cardIds: string[];
    sourceUserId: string | null;
    sourceLabel: string | null;
    updatePublisher: boolean;
    updateSourceLabel: boolean;
  }): Promise<number> {
    const { data, error } = await getSupabaseClient().rpc("admin_bulk_update_card_sources", {
      p_card_ids: input.cardIds,
      p_source_user_id: input.sourceUserId,
      p_source_label: input.sourceLabel,
      p_update_publisher: input.updatePublisher,
      p_update_source_label: input.updateSourceLabel,
    });
    if (error) throw error;
    return Number(data ?? 0);
  },

  async announceAppUpdate(version: string): Promise<number> {
    const { data, error } = await getSupabaseClient().rpc("announce_app_update", {
      p_version: version,
    });
    if (error) throw error;
    return Number(data ?? 0);
  },

  async getEconomyDashboard(): Promise<EconomyDashboardData> {
    const { data, error } = await getSupabaseClient().rpc("admin_get_economy_dashboard");
    if (error) throw error;
    return data as unknown as EconomyDashboardData;
  },

  async setLeaderboardInvisible(targetUserId: string, hidden: boolean): Promise<void> {
    const { error } = await getSupabaseClient().rpc("admin_set_leaderboard_invisible", {
      p_target_user_id: targetUserId,
      p_hidden: hidden,
    });
    if (error) throw error;
  },

  async checkAndRecompactMints(apply = false) {
    const { data, error } = await getSupabaseClient().rpc("admin_check_and_recompact_mints", {
      p_apply: apply,
    });
    if (error) throw error;
    return data as unknown as import("@/types/domain").AdminMintCheckResult;
  },

  async updateSystemRules(input: {
    maxExtraPacks: number;
    tradeMinValueRatio: number;
  }): Promise<{ max_extra_packs: number; trade_min_value_ratio: number }> {
    const { data, error } = await getSupabaseClient().rpc("admin_update_system_rules", {
      p_max_extra_packs: input.maxExtraPacks,
      p_trade_min_value_ratio: input.tradeMinValueRatio,
    });
    if (error) throw error;
    return data as unknown as { max_extra_packs: number; trade_min_value_ratio: number };
  },
};