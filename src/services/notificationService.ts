import type { Database } from "@/types/database";
import { getSupabaseClient } from "./supabaseClient";

export type NotificationRecord = Database["public"]["Tables"]["notifications"]["Row"];

export const notificationService = {
  async list(userId: string): Promise<NotificationRecord[]> {
    const { data, error } = await getSupabaseClient()
      .from("notifications")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(30);
    if (error) throw error;
    return data;
  },

  async markAllRead(userId: string): Promise<void> {
    const { error } = await getSupabaseClient()
      .from("notifications")
      .update({ is_read: true })
      .eq("user_id", userId)
      .eq("is_read", false);
    if (error) throw error;
  },

  async clearAll(userId: string): Promise<void> {
    const { error } = await getSupabaseClient()
      .from("notifications")
      .delete()
      .eq("user_id", userId);
    if (error) throw error;
  },

  subscribeUserNotifications(userId: string, onChange: () => void): () => void {
    const supabase = getSupabaseClient();
    const channel = supabase
      .channel(`notifications-${userId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` },
        () => onChange(),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  },
};