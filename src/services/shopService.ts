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
