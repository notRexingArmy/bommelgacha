import type { Json } from "@/types/database";
import type { CardRequestRecord, CardRequestWithRequester } from "@/types/domain";
import { storageService } from "./storageService";
import { getSupabaseClient } from "./supabaseClient";

export const cardRequestService = {
  async listMyRequests(userId: string): Promise<CardRequestRecord[]> {
    const { data, error } = await getSupabaseClient()
      .from("card_requests")
      .select("*")
      .eq("requester_id", userId)
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw error;
    return data;
  },

  async listAllRequests(): Promise<CardRequestWithRequester[]> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from("card_requests")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(300);
    if (error) throw error;
    const rows = data ?? [];
    const requesterIds = Array.from(new Set(rows.map((r) => r.requester_id)));
    const profileMap = new Map<string, { username: string; avatar_url: string | null }>();
    if (requesterIds.length > 0) {
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, username, avatar_url")
        .in("id", requesterIds);
      for (const p of profiles ?? []) {
        profileMap.set(p.id, { username: p.username, avatar_url: p.avatar_url });
      }
    }
    return rows.map((row) => {
      const p = profileMap.get(row.requester_id);
      return {
        ...row,
        requester_username: p?.username ?? "Unknown",
        requester_avatar_url: p?.avatar_url ?? null,
      };
    });
  },

  async submitRequest(input: {
    userId: string;
    name: string;
    suggestedRarityId: string;
    sourceLabel: string | null;
    description: string | null;
    blob: Blob;
    imageHash: string;
    imageDHash: string | null;
  }): Promise<string> {
    const imagePath = await storageService.uploadCardRequestWebp(
      input.userId,
      input.blob,
      input.imageHash,
    );
    const { data, error } = await getSupabaseClient().rpc("submit_card_request", {
      p_name: input.name,
      p_suggested_rarity_id: input.suggestedRarityId,
      p_source_label: input.sourceLabel,
      p_description: input.description,
      p_image_path: imagePath,
      p_image_hash: input.imageHash,
      p_image_dhash: input.imageDHash,
    });
    if (error) throw error;
    return data;
  },

  async acceptRequest(input: {
    requestId: string;
    name: string;
    rarityId: string;
    rank: number | null;
    sourceLabel: string | null;
    description: string | null;
    imagePath?: string | null;
    imageHash?: string | null;
    imageDHash?: string | null;
    customBorderColor: string | null;
    customStyle: Record<string, string> | null;
    reviewNote: string | null;
  }): Promise<string> {
    const { data, error } = await getSupabaseClient().rpc("review_accept_card_request", {
      p_request_id: input.requestId,
      p_name: input.name,
      p_rarity_id: input.rarityId,
      p_rank: input.rank,
      p_source_label: input.sourceLabel,
      p_description: input.description,
      p_image_path: input.imagePath ?? null,
      p_image_hash: input.imageHash ?? null,
      p_image_dhash: input.imageDHash ?? null,
      p_custom_border_color: input.customBorderColor,
      p_custom_style: (input.customStyle ?? null) as Json,
      p_review_note: input.reviewNote,
    });
    if (error) throw error;
    return data;
  },

  async rejectRequest(requestId: string, reviewNote: string | null): Promise<void> {
    const { data, error } = await getSupabaseClient().rpc("review_reject_card_request", {
      p_request_id: requestId,
      p_review_note: reviewNote,
    });
    if (error) throw error;
    if (typeof data === "string" && data.trim()) {
      await storageService.deleteCardImages([data]).catch(() => {});
    }
  },
};
