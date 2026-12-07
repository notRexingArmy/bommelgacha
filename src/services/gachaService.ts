import type {
  OpenPacksResult,
  PackStatus,
  PendingPackChoice,
  RarePullEntry,
  RecentTradeEntry,
  ResolvePackChoiceResult,
} from "@/types/domain";
import { isMobilePlatform } from "@/utils/platform";
import { mobileNotificationService } from "./mobileNotificationService";
import { getSupabaseClient } from "./supabaseClient";

export const gachaService = {
  async getPackStatus(): Promise<PackStatus> {
    const { data, error } = await getSupabaseClient().rpc("get_my_pack_status");
    if (error) throw error;
    const row = data?.[0];
    if (!row) throw new Error("Pack status unavailable");
    return row;
  },

  async openPacks(packTypeId: string, packCount: number, idempotencyKey: string): Promise<OpenPacksResult> {
    const { data, error } = await getSupabaseClient().rpc("open_packs", {
      p_pack_type_id: packTypeId,
      p_pack_count: packCount,
      p_idempotency_key: idempotencyKey,
    });
    if (error) throw error;
    if (isMobilePlatform()) {
      void mobileNotificationService.cancelPacksFullNotification();
    }
    return data as unknown as OpenPacksResult;
  },

  async flushPackAnnouncements(announcementId?: string | null): Promise<number> {
    const { data, error } = await getSupabaseClient().rpc("flush_pack_announcements", {
      p_announcement_id: announcementId ?? null,
    });
    if (error) throw error;
    return Number(data ?? 0);
  },

  async getPendingPackChoices(): Promise<PendingPackChoice[]> {
    const { data, error } = await getSupabaseClient().rpc("get_my_pending_pack_choices");
    if (error) return [];
    return (Array.isArray(data) ? data : []) as unknown as PendingPackChoice[];
  },

  async resolvePackChoice(choiceId: string, chosenCardId: string): Promise<ResolvePackChoiceResult> {
    const { data, error } = await getSupabaseClient().rpc("resolve_pack_choice", {
      p_choice_id: choiceId,
      p_chosen_card_id: chosenCardId,
    });
    if (error) throw error;
    return data as unknown as ResolvePackChoiceResult;
  },

  async fetchRarePullsFeed(limit = 20): Promise<RarePullEntry[]> {
    const supabase = getSupabaseClient();
    const rpcRes = await supabase.rpc("get_rare_pulls_feed", { p_limit: limit });
    if (!rpcRes.error && Array.isArray(rpcRes.data)) {
      return rpcRes.data as unknown as RarePullEntry[];
    }

    const { data, error } = await supabase
      .from("rare_pulls_feed")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error) throw error;

    const userIds = Array.from(new Set(data.map((r) => r.user_id)));
    const profileMap = new Map<string, { username: string; name_color: string | null; is_invisible: boolean }>();
    if (userIds.length > 0) {
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, username, name_color, is_invisible")
        .in("id", userIds);
      (profiles ?? []).forEach((p) =>
        profileMap.set(p.id, {
          username: p.username,
          name_color: p.name_color,
          is_invisible: Boolean(p.is_invisible),
        }),
      );
    }

    return data
      .filter((row) => {
        const p = profileMap.get(row.user_id);
        return Boolean(p && !p.is_invisible);
      })
      .map((row) => ({
        ...row,
        username: profileMap.get(row.user_id)?.username ?? "Player",
        name_color: profileMap.get(row.user_id)?.name_color ?? null,
      }));
  },

  subscribeRarePulls(onNewPull: () => void): () => void {
    const supabase = getSupabaseClient();
    const channel = supabase
      .channel("rare-pulls-live")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "rare_pulls_feed" },
        () => onNewPull(),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  },

  async fetchRecentTrades(userId: string, limit = 10): Promise<RecentTradeEntry[]> {
    const supabase = getSupabaseClient();
    const rpcRes = await supabase.rpc("get_my_recent_trades", { p_limit: limit });
    if (!rpcRes.error && Array.isArray(rpcRes.data)) {
      return rpcRes.data as unknown as RecentTradeEntry[];
    }

    const { data: trades, error } = await supabase
      .from("trades")
      .select("*")
      .or(`sender_id.eq.${userId},receiver_id.eq.${userId}`)
      .in("status", ["accepted", "declined", "cancelled", "reverted"])
      .order("updated_at", { ascending: false })
      .limit(limit);
    if (error) throw error;
    if (!trades.length) return [];

    const tradeIds = trades.map((t) => t.id);
    const userIds = Array.from(new Set(trades.flatMap((t) => [t.sender_id, t.receiver_id])));

    const [profilesRes, itemsRes] = await Promise.all([
      supabase.from("profiles").select("id, username").in("id", userIds),
      supabase.from("trade_items").select("trade_id, owner_side").in("trade_id", tradeIds),
    ]);

    const nameMap = new Map((profilesRes.data ?? []).map((p) => [p.id, p.username]));
    const counts = new Map<string, { sender: number; receiver: number }>();
    for (const item of itemsRes.data ?? []) {
      const c = counts.get(item.trade_id) ?? { sender: 0, receiver: 0 };
      if (item.owner_side === "sender") c.sender += 1;
      else c.receiver += 1;
      counts.set(item.trade_id, c);
    }

    return trades.map((t) => ({
      id: t.id,
      status: t.status as RecentTradeEntry["status"],
      sender_username: nameMap.get(t.sender_id) ?? "Player",
      receiver_username: nameMap.get(t.receiver_id) ?? "Player",
      sender_card_count: counts.get(t.id)?.sender ?? 0,
      receiver_card_count: counts.get(t.id)?.receiver ?? 0,
      sender_total_value: t.sender_total_value,
      receiver_total_value: t.receiver_total_value,
      completed_at: t.completed_at ?? t.updated_at,
    }));
  },
};