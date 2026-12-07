import type { AcceptTradeResult, ProfileRecord, TradeDetail, WishlistTradeMatch } from "@/types/domain";
import { getSupabaseClient } from "./supabaseClient";

export const tradeService = {
  async listApprovedPlayers(excludeUserId: string): Promise<ProfileRecord[]> {
    const { data, error } = await getSupabaseClient()
      .from("profiles")
      .select(
        "id, username, avatar_url, role, name_color, name_gradient_to, name_glow, pinned_badge_family, bommel_coins, accepting_trades, trade_banned_until, is_permanently_banned, is_invisible, game_banned_until",
      )
      .eq("status", "approved")
      .eq("is_invisible", false)
      .neq("id", excludeUserId)
      .order("username", { ascending: true });
    if (error) throw error;
    return data as unknown as ProfileRecord[];
  },

  async getIncomingPendingCount(userId: string): Promise<number> {
    const { count, error } = await getSupabaseClient()
      .from("trades")
      .select("id", { count: "exact", head: true })
      .eq("receiver_id", userId)
      .eq("status", "pending");
    if (error) throw error;
    return count ?? 0;
  },

  async listMyTrades(userId: string): Promise<TradeDetail[]> {
    const supabase = getSupabaseClient();
    const [pendingRes, historyRes] = await Promise.all([
      supabase
        .from("trades")
        .select("*")
        .or(`sender_id.eq.${userId},receiver_id.eq.${userId}`)
        .eq("status", "pending")
        .order("updated_at", { ascending: false }),
      supabase
        .from("trades")
        .select("*")
        .or(`sender_id.eq.${userId},receiver_id.eq.${userId}`)
        .neq("status", "pending")
        .order("updated_at", { ascending: false })
        .limit(10),
    ]);
    if (pendingRes.error) throw pendingRes.error;
    if (historyRes.error) throw historyRes.error;
    const trades = [...(pendingRes.data ?? []), ...(historyRes.data ?? [])].sort((a, b) =>
      b.updated_at.localeCompare(a.updated_at),
    );
    if (!trades.length) return [];

    const tradeIds = trades.map((t) => t.id);
    const userIds = Array.from(new Set(trades.flatMap((t) => [t.sender_id, t.receiver_id])));

    const [profilesRes, itemsRes] = await Promise.all([
      supabase.from("profiles").select("id, username, name_color").in("id", userIds),
      supabase.from("trade_items").select("*").in("trade_id", tradeIds),
    ]);

    const pMap = new Map((profilesRes.data ?? []).map((p) => [p.id, p]));
    const allUserCardIds = Array.from(
      new Set(
        (itemsRes.data ?? [])
          .map((item) => item.user_card_id)
          .filter((id): id is string => Boolean(id)),
      ),
    );
    const mintByUserCardId = new Map<string, number>();
    if (allUserCardIds.length > 0) {
      const { data: ucRows } = await supabase
        .from("user_cards")
        .select("id, mint_number")
        .in("id", allUserCardIds);
      for (const row of ucRows ?? []) {
        mintByUserCardId.set(row.id, row.mint_number);
      }
    }

    const itemsByTrade = new Map<string, TradeDetail["items"]>();
    for (const item of itemsRes.data ?? []) {
      const arr = itemsByTrade.get(item.trade_id) ?? [];
      arr.push({
        ...item,
        mint_number: item.user_card_id ? (mintByUserCardId.get(item.user_card_id) ?? null) : null,
      });
      itemsByTrade.set(item.trade_id, arr);
    }

    return trades.map((t) => ({
      ...t,
      sender_username: pMap.get(t.sender_id)?.username ?? "Player",
      sender_name_color: pMap.get(t.sender_id)?.name_color ?? null,
      receiver_username: pMap.get(t.receiver_id)?.username ?? "Player",
      receiver_name_color: pMap.get(t.receiver_id)?.name_color ?? null,
      items: itemsByTrade.get(t.id) ?? [],
    }));
  },

  async createTrade(
    receiverId: string,
    senderCardIds: string[],
    receiverCardIds: string[],
    parentTradeId: string | null,
    idempotencyKey: string,
    senderCoins = 0,
    receiverCoins = 0,
  ): Promise<void> {
    const { error } = await getSupabaseClient().rpc("create_trade", {
      p_receiver_id: receiverId,
      p_sender_card_ids: senderCardIds,
      p_receiver_card_ids: receiverCardIds,
      p_parent_trade_id: parentTradeId,
      p_idempotency_key: idempotencyKey,
      p_sender_coins: Math.max(0, Math.floor(senderCoins || 0)),
      p_receiver_coins: Math.max(0, Math.floor(receiverCoins || 0)),
    });
    if (error) throw error;
  },

  async acceptTrade(tradeId: string, idempotencyKey: string): Promise<AcceptTradeResult> {
    const { data, error } = await getSupabaseClient().rpc("accept_trade", {
      p_trade_id: tradeId,
      p_idempotency_key: idempotencyKey,
    });
    if (error) throw error;
    return data as unknown as AcceptTradeResult;
  },

  async declineTrade(tradeId: string, reason: string | null, idempotencyKey: string): Promise<void> {
    const { error } = await getSupabaseClient().rpc("decline_trade", {
      p_trade_id: tradeId,
      p_reason: reason,
      p_idempotency_key: idempotencyKey,
    });
    if (error) throw error;
  },

  async cancelTrade(tradeId: string, idempotencyKey: string): Promise<void> {
    const { error } = await getSupabaseClient().rpc("cancel_trade", {
      p_trade_id: tradeId,
      p_idempotency_key: idempotencyKey,
    });
    if (error) throw error;
  },

  async getWishlistMatches(): Promise<WishlistTradeMatch[]> {
    const { data, error } = await getSupabaseClient().rpc("get_wishlist_trade_matches");
    if (error) throw new Error(error.message);
    return (Array.isArray(data) ? data : []) as unknown as WishlistTradeMatch[];
  },

  subscribeUserTrades(userId: string, onChange: () => void): () => void {
    const supabase = getSupabaseClient();
    const ch = supabase
      .channel(`trades-${userId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "trades", filter: `sender_id=eq.${userId}` }, () => onChange())
      .on("postgres_changes", { event: "*", schema: "public", table: "trades", filter: `receiver_id=eq.${userId}` }, () => onChange())
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  },
};