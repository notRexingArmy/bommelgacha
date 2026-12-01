import type { Json } from "@/types/database";
import type { CardRequestRecord, CardRequestWithRequester } from "@/types/domain";
import { storageService } from "./storageService";
import { getSupabaseClient } from "./supabaseClient";

let cleanupRanThisSession = false;

export const cardRequestService = {
  async cleanupExpiredRejectedImages(): Promise<void> {
    if (cleanupRanThisSession) return;
    cleanupRanThisSession = true;
    try {
      const { data, error } = await getSupabaseClient().rpc("cleanup_expired_rejected_card_requests");
      if (error || !Array.isArray(data) || data.length === 0) return;
      await storageService.deleteCardImages(data).catch(() => {});
    } catch {
      cleanupRanThisSession = false;
    }
  },

  async getPendingCount(): Promise<number> {
    const { count, error } = await getSupabaseClient()
      .from("card_requests")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending");
    if (error) throw error;
    return count ?? 0;
  },

  async listProfileOptions(): Promise<Array<{ id: string; username: string }>> {
    const { data, error } = await getSupabaseClient()
      .from("profiles")
      .select("id, username")
      .eq("status", "approved")
      .order("username", { ascending: true });
    if (error) throw error;
    return data ?? [];
  },

  async listMyRequests(userId: string): Promise<CardRequestRecord[]> {
    const { data, error } = await getSupabaseClient()
      .from("card_requests")
      .select("*")
      .eq("requester_id", userId)
      .is("requester_dismissed_at", null)
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw error;
    return data;
  },

  async dismissMyRequest(requestId: string): Promise<void> {
    const { error } = await getSupabaseClient().rpc("dismiss_my_card_request", {
      p_request_id: requestId,
    });
    if (error) throw error;
  },

  async dismissAllMyReviewedRequests(): Promise<number> {
    const { data, error } = await getSupabaseClient().rpc("dismiss_all_my_reviewed_card_requests");
    if (error) throw error;
    return Number(data ?? 0);
  },

  async saveScannedCardDHashes(hashes: Record<string, string>): Promise<number> {
    const keys = Object.keys(hashes);
    if (keys.length === 0) return 0;
    const { data, error } = await getSupabaseClient().rpc("save_scanned_card_dhashes", {
      p_hashes: hashes as unknown as Json,
    });
    if (error) return 0;
    return Number(data ?? 0);
  },

  async listAllRequests(): Promise<CardRequestWithRequester[]> {
    void this.cleanupExpiredRejectedImages();
    const supabase = getSupabaseClient();
    const [pendingRes, approvedRes, rejectedRes] = await Promise.all([
      supabase
        .from("card_requests")
        .select("*")
        .eq("status", "pending")
        .order("created_at", { ascending: false }),
      supabase
        .from("card_requests")
        .select("*")
        .eq("status", "approved")
        .order("reviewed_at", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(30),
      supabase
        .from("card_requests")
        .select("*")
        .eq("status", "rejected")
        .order("reviewed_at", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(30),
    ]);
    if (pendingRes.error) throw pendingRes.error;
    if (approvedRes.error) throw approvedRes.error;
    if (rejectedRes.error) throw rejectedRes.error;
    const rows = [...(pendingRes.data ?? []), ...(approvedRes.data ?? []), ...(rejectedRes.data ?? [])];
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
    sourceUserId?: string | null;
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
      p_source_user_id: input.sourceUserId ?? null,
    });
    if (error) throw error;
    return data;
  },

  async updateAcceptedRequest(input: {
    requestId: string;
    name: string;
    rarityId: string;
    rank: number | null;
    sourceLabel: string | null;
    sourceUserId: string | null;
    description: string | null;
    customBorderColor: string | null;
    customStyle: Record<string, string> | null;
  }): Promise<string> {
    const { data, error } = await getSupabaseClient().rpc("review_update_accepted_card_request", {
      p_request_id: input.requestId,
      p_name: input.name,
      p_rarity_id: input.rarityId,
      p_rank: input.rank,
      p_source_label: input.sourceLabel,
      p_source_user_id: input.sourceUserId,
      p_description: input.description,
      p_custom_border_color: input.customBorderColor,
      p_custom_style: (input.customStyle ?? null) as Json,
    });
    if (error) throw error;
    return data;
  },

  async rejectRequest(requestId: string, reviewNote: string | null): Promise<void> {
    const { error } = await getSupabaseClient().rpc("review_reject_card_request", {
      p_request_id: requestId,
      p_review_note: reviewNote,
    });
    if (error) throw error;
  },

  async revertAcceptedRequest(requestId: string, reason: string | null): Promise<void> {
    const { data, error } = await getSupabaseClient().rpc("admin_revert_card_request", {
      p_request_id: requestId,
      p_reason: reason,
    });
    if (error) throw error;
    if (data && typeof data === "object" && !Array.isArray(data)) {
      const rawPaths = (data as Record<string, unknown>).deleted_image_paths;
      if (Array.isArray(rawPaths)) {
        const paths = rawPaths.filter((v): v is string => typeof v === "string" && v.trim().length > 0);
        if (paths.length > 0) {
          await storageService.deleteCardImages(paths).catch(() => {});
        }
      }
    }
  },
};
