import { getSupabaseClient } from "./supabaseClient";
import type {
  CardCopyHistory,
  CardCopyTradeEvent,
  CardOwnerEntry,
  DismantleResult,
  LeaderboardEntry,
  ProfileRecord,
  UserCardRecord,
  UserStatsRecord,
} from "@/types/domain";

const USER_CARD_COLS =
  "id, card_id, finish_id, mint_number, rank_when_obtained, original_owner_id, origin, is_traded, is_favorite, is_locked, obtained_at";

const LEADERBOARD_PROFILE_COLS =
  "id, username, avatar_url, role, name_color, name_gradient_to, name_glow, pinned_badge_family, game_banned_until, leaderboard_banned_until, updated_at";

const OWNER_PROFILE_COLS =
  "id, username, avatar_url, role, name_color, name_gradient_to, name_glow, pinned_badge_family, is_invisible, accepting_trades, trade_banned_until, is_permanently_banned, last_seen_at";

export const collectionService = {
  async fetchUserCards(userId: string): Promise<UserCardRecord[]> {
    const PAGE_SIZE = 1000;
    const all: UserCardRecord[] = [];
    for (let from = 0; ; from += PAGE_SIZE) {
      const { data, error } = await getSupabaseClient()
        .from("user_cards")
        .select(USER_CARD_COLS)
        .eq("user_id", userId)
        .order("obtained_at", { ascending: false })
        .order("id", { ascending: false })
        .range(from, from + PAGE_SIZE - 1);
      if (error) throw error;
      if (!data || data.length === 0) break;
      for (const row of data) {
        all.push({
          ...(row as unknown as Omit<UserCardRecord, "user_id" | "is_mint_hidden">),
          user_id: userId,
          is_mint_hidden: false,
        });
      }
      if (data.length < PAGE_SIZE) break;
    }
    return all;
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
    if (error) throw new Error(error.message);
  },

  async toggleLock(userCardId: string, nextValue: boolean): Promise<void> {
    const { error } = await getSupabaseClient().rpc("toggle_card_lock", {
      p_user_card_id: userCardId,
      p_is_locked: nextValue,
    });
    if (error) throw new Error(error.message);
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
    const [{ data: profilesRaw, error: pErr }, { data: stats, error: sErr }] = await Promise.all([
      supabase
        .from("profiles")
        .select(LEADERBOARD_PROFILE_COLS)
        .eq("status", "approved")
        .eq("is_invisible", false)
        .eq("is_leaderboard_invisible", false)
        .eq("is_permanently_banned", false)
        .eq("is_leaderboard_permanently_banned", false),
      supabase.from("user_stats").select("*"),
    ]);
    if (pErr) throw pErr;
    if (sErr) throw sErr;

    const profiles = profilesRaw as unknown as ProfileRecord[];
    const now = Date.now();
    const visibleProfiles = profiles.filter((p) => {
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
    const PAGE_SIZE = 1000;
    const copies: Array<{ user_id: string; finish_id: string; mint_number: number }> = [];
    for (let from = 0; ; from += PAGE_SIZE) {
      const { data, error } = await supabase
        .from("user_cards")
        .select("user_id, finish_id, mint_number")
        .eq("card_id", cardId)
        .order("mint_number", { ascending: true })
        .order("id", { ascending: true })
        .range(from, from + PAGE_SIZE - 1);
      if (error) throw error;
      if (!data || data.length === 0) break;
      copies.push(...data);
      if (data.length < PAGE_SIZE) break;
    }
    if (!copies.length) return [];

    const userIds = Array.from(new Set(copies.map((c) => c.user_id)));
    const profiles: ProfileRecord[] = [];
    const CHUNK = 500;
    for (let i = 0; i < userIds.length; i += CHUNK) {
      const chunk = userIds.slice(i, i + CHUNK);
      const { data: profilesRaw, error: pErr } = await supabase
        .from("profiles")
        .select(OWNER_PROFILE_COLS)
        .in("id", chunk)
        .eq("is_invisible", false);
      if (pErr) throw pErr;
      if (profilesRaw) {
        profiles.push(...(profilesRaw as unknown as ProfileRecord[]));
      }
    }

    const profileMap = new Map(profiles.map((p) => [p.id, p]));
    const byUser = new Map<string, CardOwnerEntry>();
    for (const copy of copies) {
      const profile = profileMap.get(copy.user_id);
      if (!profile || profile.is_invisible) continue;
      const entry = byUser.get(copy.user_id) ?? {
        profile,
        totalCopies: 0,
        finishCounts: {},
        topMints: [],
      };
      entry.totalCopies += 1;
      const slug = finishSlugById.get(copy.finish_id) ?? "normal";
      entry.finishCounts[slug] = (entry.finishCounts[slug] ?? 0) + 1;
      if (copy.mint_number >= 1 && copy.mint_number <= 3) {
        if (!entry.topMints.some((m) => m.mint === copy.mint_number && m.finishSlug === slug)) {
          entry.topMints.push({ mint: copy.mint_number, finishSlug: slug });
        }
      }
      byUser.set(copy.user_id, entry);
    }
    return Array.from(byUser.values())
      .map((entry) => ({
        ...entry,
        topMints: entry.topMints.sort((a, b) => a.mint - b.mint),
      }))
      .sort((a, b) => {
        const bestA = a.topMints[0]?.mint ?? Number.MAX_SAFE_INTEGER;
        const bestB = b.topMints[0]?.mint ?? Number.MAX_SAFE_INTEGER;
        if (bestA !== bestB) return bestA - bestB;
        return b.totalCopies - a.totalCopies;
      });
  },

  async fetchGloballyCollectedCardIds(finishId?: string | null): Promise<string[]> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc("get_globally_collected_card_ids", {
      p_finish_id: finishId ?? null,
    });
    if (!error && Array.isArray(data)) {
      return data;
    }
    let query = supabase.from("user_cards").select("card_id");
    if (finishId) {
      query = query.eq("finish_id", finishId);
    }
    const { data: rows, error: rErr } = await query.limit(5000);
    if (rErr) throw rErr;
    return Array.from(new Set((rows ?? []).map((r) => r.card_id)));
  },

  async fetchCardCopiesHistory(copies: UserCardRecord[]): Promise<Record<string, CardCopyHistory>> {
    if (copies.length === 0) return {};
    const supabase = getSupabaseClient();
    const copyIds = copies.map((c) => c.id);

    const { data: tradeItems, error: itemErr } = await supabase
      .from("trade_items")
      .select("trade_id, user_card_id, owner_side")
      .in("user_card_id", copyIds);
    if (itemErr) throw itemErr;

    const tradeIds = Array.from(new Set((tradeItems ?? []).map((ti) => ti.trade_id)));
    const acceptedTradeMap = new Map<
      string,
      { id: string; sender_id: string; receiver_id: string; completed_at: string | null; updated_at: string }
    >();

    if (tradeIds.length > 0) {
      const { data: trades, error: tradeErr } = await supabase
        .from("trades")
        .select("id, sender_id, receiver_id, completed_at, updated_at")
        .in("id", tradeIds)
        .eq("status", "accepted");
      if (tradeErr) throw tradeErr;
      for (const tr of trades ?? []) {
        acceptedTradeMap.set(tr.id, tr);
      }
    }

    const userIds = new Set<string>();
    for (const copy of copies) {
      userIds.add(copy.user_id);
      if (copy.original_owner_id) userIds.add(copy.original_owner_id);
    }
    for (const tr of acceptedTradeMap.values()) {
      userIds.add(tr.sender_id);
      userIds.add(tr.receiver_id);
    }

    const usernameMap = new Map<string, string>();
    if (userIds.size > 0) {
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, username")
        .in("id", Array.from(userIds));
      for (const p of profiles ?? []) {
        usernameMap.set(p.id, p.username);
      }
    }

    const eventsByCopy = new Map<string, CardCopyTradeEvent[]>();
    for (const ti of tradeItems ?? []) {
      if (!ti.user_card_id) continue;
      const tr = acceptedTradeMap.get(ti.trade_id);
      if (!tr) continue;
      const fromUserId = ti.owner_side === "sender" ? tr.sender_id : tr.receiver_id;
      const toUserId = ti.owner_side === "sender" ? tr.receiver_id : tr.sender_id;
      const list = eventsByCopy.get(ti.user_card_id) ?? [];
      list.push({
        tradeId: tr.id,
        fromUserId,
        fromUsername: usernameMap.get(fromUserId) ?? "Unknown",
        toUserId,
        toUsername: usernameMap.get(toUserId) ?? "Unknown",
        tradedAt: tr.completed_at ?? tr.updated_at,
      });
      eventsByCopy.set(ti.user_card_id, list);
    }

    const result: Record<string, CardCopyHistory> = {};
    for (const copy of copies) {
      const trades = (eventsByCopy.get(copy.id) ?? []).sort(
        (a, b) => new Date(a.tradedAt).getTime() - new Date(b.tradedAt).getTime(),
      );
      const origId = copy.original_owner_id ?? trades[0]?.fromUserId ?? copy.user_id;
      result[copy.id] = {
        userCardId: copy.id,
        originalOwnerId: origId,
        originalOwnerUsername: origId ? (usernameMap.get(origId) ?? "Unknown") : null,
        trades,
      };
    }

    return result;
  },
};