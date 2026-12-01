import { getSupabaseClient } from "./supabaseClient";

export const sessionService = {
  async startSession(): Promise<void> {
    const { error } = await getSupabaseClient().rpc("start_user_session");
    if (error) throw error;
  },

  async heartbeatSession(): Promise<void> {
    const { error } = await getSupabaseClient().rpc("touch_presence");
    if (error) throw error;
  },
};
