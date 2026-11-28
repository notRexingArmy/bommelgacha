import type { BugReportRecord, FriendEntry } from "@/types/domain";
import { getSupabaseClient } from "./supabaseClient";

export const socialService = {
  async listFriends(userId: string): Promise<FriendEntry[]> {
    const supabase = getSupabaseClient();
    const { data: rows, error } = await supabase
      .from("friendships")
      .select("*")
      .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`)
      .neq("status", "declined")
      .order("updated_at", { ascending: false });
    if (error) throw error;
    if (!rows.length) return [];

    const otherIds = Array.from(new Set(rows.map((r) => (r.requester_id === userId ? r.addressee_id : r.requester_id))));
    const { data: profiles, error: pErr } = await supabase.from("profiles").select("*").in("id", otherIds);
    if (pErr) throw pErr;
    const pMap = new Map(profiles.map((p) => [p.id, p]));

    return rows
      .map((row) => {
        const otherId = row.requester_id === userId ? row.addressee_id : row.requester_id;
        const other = pMap.get(otherId);
        if (!other) return null;
        const direction: FriendEntry["direction"] =
          row.status === "accepted" ? "accepted" : row.requester_id === userId ? "outgoing" : "incoming";
        return { friendship_id: row.id, status: row.status, direction, other_profile: other, created_at: row.created_at };
      })
      .filter((x): x is FriendEntry => Boolean(x));
  },

  async sendFriendRequest(userId: string, addresseeId: string): Promise<void> {
    const { error } = await getSupabaseClient()
      .from("friendships")
      .insert({ requester_id: userId, addressee_id: addresseeId, status: "pending" });
    if (error) throw error;
  },

  async respondFriendRequest(friendshipId: string, status: "accepted" | "declined"): Promise<void> {
    const { error } = await getSupabaseClient().from("friendships").update({ status }).eq("id", friendshipId);
    if (error) throw error;
  },

  async removeFriend(friendshipId: string): Promise<void> {
    const { error } = await getSupabaseClient().from("friendships").delete().eq("id", friendshipId);
    if (error) throw error;
  },

  async listMyBugReports(userId: string): Promise<BugReportRecord[]> {
    const { data, error } = await getSupabaseClient()
      .from("bug_reports")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return data;
  },

  async submitBugReport(userId: string, title: string, description: string): Promise<void> {
    const { error } = await getSupabaseClient().from("bug_reports").insert({
      user_id: userId,
      title: title.trim(),
      description: description.trim(),
    });
    if (error) throw error;
  },
};