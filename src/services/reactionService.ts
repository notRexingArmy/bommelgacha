import type { RarePullReactionRecord } from "@/types/domain";
import { getSupabaseClient } from "./supabaseClient";

export const RARE_PULL_EMOJIS = [
  "🔥",
  "🎉",
  "😱",
  "💀",
  "❤️",
  "😂",
  "🍀",
  "🤯",
  "😭",
  "👀",
  "✨",
  "🥀",
  "🙅‍♂️",
  "🗣️",
  "🐟",
  "🗿",
  "🏳️‍🌈",
] as const;

export const reactionService = {
  async fetchReactionsForPulls(pullIds: string[]): Promise<RarePullReactionRecord[]> {
    if (pullIds.length === 0) return [];
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from("rare_pull_reactions")
      .select("*")
      .in("pull_id", pullIds)
      .order("created_at", { ascending: true });
    if (error) throw error;
    if (!data.length) return [];

    const userIds = Array.from(new Set(data.map((r) => r.user_id)));
    const { data: profiles } = await supabase
      .from("profiles")
      .select("id, username, avatar_url")
      .in("id", userIds);
    const pMap = new Map((profiles ?? []).map((p) => [p.id, p]));

    return data.map((r) => ({
      ...r,
      username: pMap.get(r.user_id)?.username ?? "Player",
      avatar_url: pMap.get(r.user_id)?.avatar_url ?? null,
    }));
  },

  async toggleReaction(pullId: string, emoji: string): Promise<{ reacted: boolean }> {
    const { data, error } = await getSupabaseClient().rpc("toggle_rare_pull_reaction", {
      p_pull_id: pullId,
      p_emoji: emoji,
    });
    if (error) throw error;
    return data as unknown as { reacted: boolean };
  },
};
