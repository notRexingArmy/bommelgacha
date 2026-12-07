import type { AutoEventConfig, DiscordWebhookConfig, LiveEventAccent, LiveEventRecord } from "@/types/domain";
import { getSupabaseClient } from "./supabaseClient";

export const liveEventService = {
  async listActiveEvents(): Promise<LiveEventRecord[]> {
    const { data, error } = await getSupabaseClient().rpc("list_active_live_events");
    if (error) return [];
    return (Array.isArray(data) ? data : []) as unknown as LiveEventRecord[];
  },

  async adminListEvents(): Promise<LiveEventRecord[]> {
    const { data, error } = await getSupabaseClient().rpc("admin_list_live_events");
    if (error) throw new Error(error.message);
    return (Array.isArray(data) ? data : []) as unknown as LiveEventRecord[];
  },

  async adminUpsertEvent(input: {
    id: string | null;
    title_de: string;
    title_en: string;
    description_de: string;
    description_en: string;
    accent_color: LiveEventAccent;
    holo_multiplier: number;
    bommel_multiplier: number;
    dismantle_multiplier: number;
    pack_regen_multiplier: number;
    boost_rarity_id?: string | null;
    boost_rarity_multiplier?: number;
    starts_at: string;
    ends_at: string;
    is_active: boolean;
  }): Promise<string> {
    const { data, error } = await getSupabaseClient().rpc("admin_upsert_live_event", {
      p_id: input.id,
      p_title_de: input.title_de,
      p_title_en: input.title_en,
      p_description_de: input.description_de,
      p_description_en: input.description_en,
      p_accent_color: input.accent_color,
      p_holo_multiplier: input.holo_multiplier,
      p_bommel_multiplier: input.bommel_multiplier,
      p_dismantle_multiplier: input.dismantle_multiplier,
      p_pack_regen_multiplier: input.pack_regen_multiplier,
      p_starts_at: input.starts_at,
      p_ends_at: input.ends_at,
      p_is_active: input.is_active,
      p_boost_rarity_id: input.boost_rarity_id ?? null,
      p_boost_rarity_multiplier: input.boost_rarity_multiplier ?? 1,
      p_is_auto: false,
    });
    if (error) throw new Error(error.message);
    return String(data);
  },

  async adminDeleteEvent(id: string): Promise<void> {
    const { error } = await getSupabaseClient().rpc("admin_delete_live_event", { p_id: id });
    if (error) throw new Error(error.message);
  },

  async adminGetDiscordWebhook(): Promise<DiscordWebhookConfig> {
    const { data, error } = await getSupabaseClient().rpc("admin_get_discord_webhook_config");
    if (error) throw new Error(error.message);
    return data as unknown as DiscordWebhookConfig;
  },

  async adminSaveDiscordWebhook(input: {
    webhook_url: string;
    enabled: boolean;
    min_rarity_sort: number;
    include_first_discovery: boolean;
    include_bommel_finish: boolean;
    include_live_events?: boolean;
    events_webhook_url?: string;
  }): Promise<DiscordWebhookConfig> {
    const { data, error } = await getSupabaseClient().rpc("admin_save_discord_webhook_config", {
      p_webhook_url: input.webhook_url,
      p_enabled: input.enabled,
      p_min_rarity_sort: input.min_rarity_sort,
      p_include_first_discovery: input.include_first_discovery,
      p_include_bommel_finish: input.include_bommel_finish,
      p_include_live_events: input.include_live_events ?? true,
      p_events_webhook_url: input.events_webhook_url ?? "",
    });
    if (error) throw new Error(error.message);
    return data as unknown as DiscordWebhookConfig;
  },

  async adminTestDiscordWebhook(kind: "rare_pull" | "event" = "rare_pull"): Promise<void> {
    const { error } = await getSupabaseClient().rpc("admin_test_discord_webhook", {
      p_kind: kind,
    });
    if (error) throw new Error(error.message);
  },

  async getAutoEventStatus(): Promise<AutoEventConfig> {
    const { data, error } = await getSupabaseClient().rpc("get_auto_event_status");
    if (error) {
      return {
        enabled: false,
        interval_hours: 6,
        duration_minutes: 60,
        next_trigger_at: null,
        last_triggered_at: null,
        last_event_id: null,
      };
    }
    return data as unknown as AutoEventConfig;
  },

  async adminSaveAutoEventConfig(input: {
    enabled: boolean;
    interval_hours: number;
    duration_minutes: number;
  }): Promise<AutoEventConfig> {
    const { data, error } = await getSupabaseClient().rpc("admin_save_auto_event_config", {
      p_enabled: input.enabled,
      p_interval_hours: input.interval_hours,
      p_duration_minutes: input.duration_minutes,
    });
    if (error) throw new Error(error.message);
    return data as unknown as AutoEventConfig;
  },

  async adminTriggerAutoEventNow(): Promise<AutoEventConfig> {
    const { data, error } = await getSupabaseClient().rpc("admin_trigger_auto_event_now");
    if (error) throw new Error(error.message);
    return data as unknown as AutoEventConfig;
  },
};
