import type {
  ProfileRevertNoticeRecord,
  ProfileRevertRestoredStats,
  UserSessionRecord,
  UserSessionSnapshot,
} from "@/types/domain";
import { getSupabaseClient } from "./supabaseClient";

let activeSessionId: string | null = null;

function normalizeSnapshot(raw: unknown): UserSessionSnapshot {
  const obj = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const statsRaw =
    obj.stats && typeof obj.stats === "object" && !Array.isArray(obj.stats)
      ? (obj.stats as Record<string, unknown>)
      : {};
  return {
    bommel_coins: Number(obj.bommel_coins ?? 0),
    packs_stored: Number(obj.packs_stored ?? 0),
    last_pack_regen_at: typeof obj.last_pack_regen_at === "string" ? obj.last_pack_regen_at : undefined,
    login_streak: Number(obj.login_streak ?? 0),
    longest_login_streak: Number(obj.longest_login_streak ?? 0),
    last_login_claim_date: typeof obj.last_login_claim_date === "string" ? obj.last_login_claim_date : null,
    dismantled_total: Number(obj.dismantled_total ?? 0),
    stats: {
      total_points: Number(statsRaw.total_points ?? 0),
      unique_cards: Number(statsRaw.unique_cards ?? 0),
      total_cards: Number(statsRaw.total_cards ?? 0),
      finish_counts:
        statsRaw.finish_counts && typeof statsRaw.finish_counts === "object" && !Array.isArray(statsRaw.finish_counts)
          ? (statsRaw.finish_counts as Record<string, number>)
          : {},
      packs_opened: Number(statsRaw.packs_opened ?? 0),
    },
    cards: Array.isArray(obj.cards) ? (obj.cards as UserSessionSnapshot["cards"]) : [],
    badges: Array.isArray(obj.badges) ? (obj.badges as UserSessionSnapshot["badges"]) : [],
  };
}

function normalizeRestoredStats(raw: unknown): ProfileRevertRestoredStats {
  const obj = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const prevRaw =
    obj.previous && typeof obj.previous === "object" && !Array.isArray(obj.previous)
      ? (obj.previous as Record<string, unknown>)
      : null;
  return {
    total_points: Number(obj.total_points ?? 0),
    unique_cards: Number(obj.unique_cards ?? 0),
    total_cards: Number(obj.total_cards ?? 0),
    packs_opened: Number(obj.packs_opened ?? 0),
    bommel_coins: Number(obj.bommel_coins ?? 0),
    packs_stored: Number(obj.packs_stored ?? 0),
    login_streak: Number(obj.login_streak ?? 0),
    previous: prevRaw
      ? {
          total_points: Number(prevRaw.total_points ?? 0),
          unique_cards: Number(prevRaw.unique_cards ?? 0),
          total_cards: Number(prevRaw.total_cards ?? 0),
          packs_opened: Number(prevRaw.packs_opened ?? 0),
          bommel_coins: Number(prevRaw.bommel_coins ?? 0),
          packs_stored: Number(prevRaw.packs_stored ?? 0),
          login_streak: Number(prevRaw.login_streak ?? 0),
        }
      : undefined,
  };
}

export const sessionService = {
  getActiveSessionId(): string | null {
    return activeSessionId;
  },

  async startSession(): Promise<string | null> {
    const { data, error } = await getSupabaseClient().rpc("start_user_session");
    if (error) throw error;
    activeSessionId = typeof data === "string" ? data : null;
    return activeSessionId;
  },

  async heartbeatSession(): Promise<void> {
    const { error } = await getSupabaseClient().rpc("heartbeat_user_session", {
      p_session_id: activeSessionId,
    });
    if (error) throw error;
  },

  async endSession(): Promise<void> {
    const sid = activeSessionId;
    activeSessionId = null;
    const { error } = await getSupabaseClient().rpc("end_user_session", {
      p_session_id: sid,
    });
    if (error) throw error;
  },

  async listUserSessions(userId: string): Promise<UserSessionRecord[]> {
    const { data, error } = await getSupabaseClient()
      .from("user_sessions")
      .select("*")
      .eq("user_id", userId)
      .order("started_at", { ascending: false })
      .limit(50);
    if (error) throw error;
    return data.map((row) => ({
      id: row.id,
      user_id: row.user_id,
      started_at: row.started_at,
      last_active_at: row.last_active_at,
      ended_at: row.ended_at,
      snapshot_at: row.snapshot_at,
      snapshot: normalizeSnapshot(row.snapshot),
    }));
  },

  async revertUserToSession(sessionId: string, reason: string | null): Promise<void> {
    const { error } = await getSupabaseClient().rpc("admin_revert_user_to_session", {
      p_session_id: sessionId,
      p_reason: reason?.trim() ? reason.trim() : null,
    });
    if (error) throw error;
  },

  async listUnacknowledgedRevertNotices(userId: string): Promise<ProfileRevertNoticeRecord[]> {
    const { data, error } = await getSupabaseClient()
      .from("profile_revert_notices")
      .select("*")
      .eq("user_id", userId)
      .is("acknowledged_at", null)
      .order("created_at", { ascending: true });
    if (error) throw error;
    return data.map((row) => ({
      id: row.id,
      user_id: row.user_id,
      admin_id: row.admin_id,
      session_id: row.session_id,
      reverted_to_at: row.reverted_to_at,
      reason: row.reason,
      restored_stats: normalizeRestoredStats(row.restored_stats),
      created_at: row.created_at,
      acknowledged_at: row.acknowledged_at,
    }));
  },

  async acknowledgeRevertNotice(noticeId: string): Promise<void> {
    const { error } = await getSupabaseClient().rpc("acknowledge_profile_revert_notice", {
      p_notice_id: noticeId,
    });
    if (error) throw error;
  },
};
