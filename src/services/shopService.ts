import type {
  BuyPackResult,
  DailyPackShopStatus,
  RedeemCodeResult,
  ShopItemRecord,
  UserCosmeticRecord,
} from "@/types/domain";
import { getSupabaseClient } from "./supabaseClient";

export const shopService = {
  async buyPack(packTypeId: string, idempotencyKey: string, quantity = 1): Promise<BuyPackResult> {
    const { data, error } = await getSupabaseClient().rpc("buy_pack", {
      p_pack_type_id: packTypeId,
      p_idempotency_key: idempotencyKey,
      p_quantity: quantity,
    });
    if (error) throw error;
    return data as unknown as BuyPackResult;
  },

  async fetchDailyPackShopStatus(): Promise<DailyPackShopStatus[]> {
    const { data, error } = await getSupabaseClient().rpc("get_daily_pack_shop_status");
    if (error) throw error;
    return (data as unknown as DailyPackShopStatus[]) ?? [];
  },

  async fetchShopCosmetics(): Promise<ShopItemRecord[]> {
    const { data, error } = await getSupabaseClient()
      .from("shop_items")
      .select("*")
      .eq("is_active", true)
      .order("coin_price", { ascending: true });
    if (error) throw error;
    return data;
  },

  async fetchUserCosmetics(userId: string): Promise<UserCosmeticRecord[]> {
    const { data, error } = await getSupabaseClient()
      .from("user_cosmetics")
      .select("*")
      .eq("user_id", userId);
    if (error) throw error;
    return data;
  },

  async fetchEquippedSocialCosmetics(
    userIds: string[],
  ): Promise<Record<string, { frameClass?: string; nameClass?: string }>> {
    const uniqueIds = Array.from(new Set(userIds.filter(Boolean)));
    if (uniqueIds.length === 0) return {};

    const supabase = getSupabaseClient();
    const [itemsRes, equippedRes] = await Promise.all([
      supabase
        .from("shop_items")
        .select("id, category, asset_config")
        .in("category", ["profile_frame", "name_style"])
        .eq("is_active", true),
      supabase
        .from("user_cosmetics")
        .select("user_id, shop_item_id")
        .in("user_id", uniqueIds)
        .eq("is_equipped", true),
    ]);
    if (itemsRes.error || equippedRes.error || !itemsRes.data || !equippedRes.data) {
      return {};
    }

    const itemMap = new Map(itemsRes.data.map((i) => [i.id, i]));
    const out: Record<string, { frameClass?: string; nameClass?: string }> = {};
    for (const row of equippedRes.data) {
      const item = itemMap.get(row.shop_item_id);
      if (!item) continue;
      const cfg = (item.asset_config ?? {}) as Record<string, string | undefined>;
      const entry = out[row.user_id] ?? {};
      if (item.category === "profile_frame" && cfg.ringClass) {
        entry.frameClass = cfg.ringClass;
      } else if (item.category === "name_style" && cfg.className) {
        entry.nameClass = cfg.className;
      }
      out[row.user_id] = entry;
    }
    return out;
  },

  async buyCosmetic(shopItemId: string, idempotencyKey: string): Promise<{ new_balance: number; shop_item_id: string }> {
    const { data, error } = await getSupabaseClient().rpc("buy_cosmetic_item", {
      p_shop_item_id: shopItemId,
      p_idempotency_key: idempotencyKey,
    });
    if (error) throw error;
    return data as unknown as { new_balance: number; shop_item_id: string };
  },

  async equipCosmetic(shopItemId: string, equip: boolean): Promise<void> {
    const { error } = await getSupabaseClient().rpc("equip_cosmetic_item", {
      p_shop_item_id: shopItemId,
      p_equip: equip,
    });
    if (error) throw error;
  },

  async redeemCode(code: string, idempotencyKey: string): Promise<RedeemCodeResult> {
    const { data, error } = await getSupabaseClient().rpc("redeem_promo_code", {
      p_code: code,
      p_idempotency_key: idempotencyKey,
    });
    if (error) throw error;
    return data as unknown as RedeemCodeResult;
  },
};
