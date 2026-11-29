import { getSupabaseClient } from "./supabaseClient";
import type {
  CardOwnerEntry,
  CardRankHistoryRecord,
  DismantleResult,
  LeaderboardEntry,
  ProfileRecord,
  UserCardRecord,
  UserStatsRecord,
} from "@/types/domain";

export const collectionService = {
  async fetchUserCards(userId: string): Promise<UserCardRecord[]> {
    const { data, error } = await getSupabaseClient()
      .from("user_cards")
      .select("*")
      .eq("user_id", userId)
      .order("obtained_at", { ascending: false });
    if (error) throw error;
    return data;
  },

  async fetchUserStats(userId: string): Promise<UserStatsRecord> {
    const { data, error } = await getSupabaseClient()
      .from("user_stats")
      .select("*")
      .eq("user_id", userId)
      .single();
    if (error) throw error;
    return data;
  },

  async fetchProfileById(userId: string): Promise<ProfileRecord | null> {
    const { data, error } = await getSupabaseClient()
      .from("profiles")
      .select("*")
      .eq("id", userId)
      .maybeSingle();
    if (error) throw error;
    return data;
  },

  async fetchPendingTradeCardIds(userId: string): Promise<string[]> {
    const supabase = getSupabaseClient();
    const { data: trades, error: tErr } = await supabase
      .from("trades")
      .select("id")
      .eq("status", "pending")
      .or(`sender_id.eq.${userId},receiver_id.eq.${userId}`);
    if (tErr) throw tErr;
    if (!trades.length) return [];

    const { data: items, error: iErr } = await supabase
      .from("trade_items")
      .select("user_card_id")
      .in("trade_id", trades.map((t) => t.id))
      .not("user_card_id", "is", null);
    if (iErr) throw iErr;
    return items.map((i) => i.user_card_id).filter((id): id is string => Boolean(id));
  },

  async toggleFavorite(userCardId: string, nextValue: boolean): Promise<void> {
    const { error } = await getSupabaseClient().rpc("toggle_card_favorite", {
      p_user_card_id: userCardId,
      p_is_favorite: nextValue,
    });
    if (error) throw error;
  },

  async dismantleCard(userCardId: string, idempotencyKey: string): Promise<DismantleResult> {
    const { data, error } = await getSupabaseClient().rpc("dismantle_card", {
      p_user_card_id: userCardId,
      p_idempotency_key: idempotencyKey,
    });
    if (error) throw error;
    return data as unknown as DismantleResult;
  },

  async bulkDismantle(
    rarityIds: string[],
    keepCount: number,
    excludeFavorites: boolean,
    excludeSpecialFinishes: boolean,
    idempotencyKey: string,
  ): Promise<DismantleResult> {
    const { data, error } = await getSupabaseClient().rpc("bulk_dismantle_cards", {
      p_rarity_ids: rarityIds,
      p_keep_count: keepCount,
      p_exclude_favorites: excludeFavorites,
      p_exclude_special_finishes: excludeSpecialFinishes,
      p_idempotency_key: idempotencyKey,
    });
    if (error) throw error;
    return data as unknown as DismantleResult;
  },

  async fetchLeaderboard(): Promise<LeaderboardEntry[]> {
    const supabase = getSupabaseClient();
    const [{ data: profiles, error: pErr }, { data: stats, error: sErr }] = await Promise.all([
      supabase.from("profiles").select("*").eq("status", "approved"),
      supabase.from("user_stats").select("*"),
    ]);
    if (pErr) throw pErr;
    if (sErr) throw sErr;

    const now = Date.now();
    const visibleProfiles = profiles.filter((p) => {
      if (p.is_invisible) return false;
      if (p.is_permanently_banned || p.is_leaderboard_permanently_banned) return false;
      if (p.game_banned_until && new Date(p.game_banned_until).getTime() > now) return false;
      if (p.leaderboard_banned_until && new Date(p.leaderboard_banned_until).getTime() > now) return false;
      return true;
    });

    const statsMap = new Map(stats.map((s) => [s.user_id, s]));
    return visibleProfiles
      .map((profile) => ({
        profile,
        stats: statsMap.get(profile.id) ?? {
          user_id: profile.id,
          total_points: 0,
          unique_cards: 0,
          total_cards: 0,
          finish_counts: {},
          packs_opened: 0,
          updated_at: profile.updated_at,
        },
      }))
      .sort((a, b) => b.stats.total_points - a.stats.total_points)
      .map((entry, idx) => ({ rank: idx + 1, ...entry }));
  },

  async fetchCardOwners(cardId: string, finishSlugById: Map<string, string>): Promise<CardOwnerEntry[]> {
    const supabase = getSupabaseClient();
    const { data: copies, error } = await supabase
      .from("user_cards")
      .select("user_id, finish_id")
      .eq("card_id", cardId);
    if (error) throw error;
    if (!copies.length) return [];

    const userIds = Array.from(new Set(copies.map((c) => c.user_id)));
    const { data: profiles, error: pErr } = await supabase.from("profiles").select("*").in("id", userIds);
    if (pErr) throw pErr;

    const profileMap = new Map(profiles.map((p) => [p.id, p]));
    const byUser = new Map<string, CardOwnerEntry>();
    for (const copy of copies) {
      const profile = profileMap.get(copy.user_id);
      if (!profile || profile.is_invisible) continue;
      const entry = byUser.get(copy.user_id) ?? { profile, totalCopies: 0, finishCounts: {} };
      entry.totalCopies += 1;
      const slug = finishSlugById.get(copy.finish_id) ?? "normal";
      entry.finishCounts[slug] = (entry.finishCounts[slug] ?? 0) + 1;
      byUser.set(copy.user_id, entry);
    }
    return Array.from(byUser.values()).sort((a, b) => b.totalCopies - a.totalCopies);
  },

  async fetchGloballyCollectedCardIds(): Promise<string[]> {
    const supabase = getSupabaseClient();
    const { data: profiles, error: pErr } = await supabase
      .from("profiles")
      .select("id, is_invisible")
      .eq("status", "approved");
    if (pErr) throw pErr;
    const visibleIds = new Set(
      (profiles ?? []).filter((p) => !p.is_invisible).map((p) => p.id),
    );
    if (visibleIds.size === 0) return [];

    const collected = new Set<string>();
    const pageSize = 1000;
    let from = 0;
    while (true) {
      const { data: rows, error } = await supabase
        .from("user_cards")
        .select("card_id, user_id")
        .range(from, from + pageSize - 1);
      if (error) throw error;
      if (!rows || rows.length === 0) break;
      for (const row of rows) {
        if (visibleIds.has(row.user_id)) {
          collected.add(row.card_id);
        }
      }
      if (rows.length < pageSize) break;
      from += pageSize;
    }
    return Array.from(collected);
  },

  async fetchCardRankHistory(cardId: string): Promise<CardRankHistoryRecord[]> {
    const { data, error } = await getSupabaseClient()
      .from("card_rank_history")
      .select("*")
      .eq("card_id", cardId)
      .order("changed_at", { ascending: false })
      .limit(30);
    if (error) throw error;
    return data;
  },
};