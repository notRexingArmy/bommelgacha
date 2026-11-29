import type { WishlistItemRecord } from "@/types/domain";
import { getSupabaseClient } from "./supabaseClient";

export const wishlistService = {
  async fetchUserWishlist(userId: string): Promise<WishlistItemRecord[]> {
    const { data, error } = await getSupabaseClient()
      .from("user_wishlists")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return data;
  },

  async toggleWishlistItem(cardId: string, finishId: string | null): Promise<{ wishlisted: boolean }> {
    const { data, error } = await getSupabaseClient().rpc("toggle_wishlist_item", {
      p_card_id: cardId,
      p_finish_id: finishId,
    });
    if (error) throw error;
    return data as unknown as { wishlisted: boolean };
  },
};
